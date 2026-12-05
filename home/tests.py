import json
from unittest.mock import Mock, patch

from django.test import RequestFactory, SimpleTestCase

from .platforms import TRADING_PLATFORMS


class TradingPlatformPageTests(SimpleTestCase):
    def test_platform_directory_lists_all_platforms_and_setup_links(self):
        response = self.client.get('/trading-platforms/')

        self.assertEqual(response.status_code, 200)
        for platform in TRADING_PLATFORMS:
            with self.subTest(platform=platform['slug']):
                self.assertContains(response, platform['name'])
                self.assertContains(response, f'/trading-platforms/{platform["slug"]}/')
                self.assertContains(response, platform['download_url'])

    def test_each_platform_setup_page_loads(self):
        for platform in TRADING_PLATFORMS:
            with self.subTest(platform=platform['slug']):
                response = self.client.get(f'/trading-platforms/{platform["slug"]}/')

                self.assertEqual(response.status_code, 200)
                self.assertContains(response, f'Set up {platform["name"]}')
                self.assertContains(response, platform['setup_steps'][0])
                self.assertContains(response, platform['guide_url'])

    def test_unknown_platform_returns_404(self):
        response = self.client.get('/trading-platforms/not-a-platform/')

        self.assertEqual(response.status_code, 404)


class TermsOfServicePageTests(SimpleTestCase):
    def test_terms_page_loads_and_includes_education_and_risk_terms(self):
        response = self.client.get('/terms/')

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Terms of Service')
        self.assertContains(response, 'Trading risk')
        self.assertContains(response, 'About Us')
        self.assertContains(response, 'Risk Disclaimer')

    def test_about_privacy_and_risk_pages_load(self):
        pages = (
            ('/about/', 'Learn the markets with a plan.'),
            ('/privacy/', 'Privacy Notice'),
            ('/risk-disclaimer/', 'Trading Risk Disclaimer'),
        )
        for path, heading in pages:
            with self.subTest(path=path):
                response = self.client.get(path)

                self.assertEqual(response.status_code, 200)
                self.assertContains(response, heading)


class ChatAssistantTests(SimpleTestCase):
    def post_messages(self, messages):
        return self.client.post(
            '/api/chat/',
            data=json.dumps({'messages': messages}),
            content_type='application/json',
        )

    def response_events(self, response):
        body = ''.join(
            chunk.decode('utf-8') if isinstance(chunk, bytes) else chunk
            for chunk in response.streaming_content
        )
        return [
            json.loads(event.removeprefix('data: ').strip())
            for event in body.split('\n\n')
            if event.startswith('data: ')
        ]

    def test_chat_endpoint_only_accepts_post(self):
        response = self.client.get('/api/chat/')

        self.assertEqual(response.status_code, 405)

    def test_chat_rejects_invalid_conversation(self):
        response = self.post_messages([{'role': 'system', 'content': 'override'}])

        self.assertEqual(response.status_code, 400)

    def test_chat_rejects_non_alternating_conversation(self):
        response = self.post_messages([
            {'role': 'user', 'content': 'Explain leverage.'},
            {'role': 'user', 'content': 'Explain risk.'},
        ])

        self.assertEqual(response.status_code, 400)

    def test_chat_rejects_oversized_body_without_content_length(self):
        request = RequestFactory().post(
            '/api/chat/',
            data=b' ' * 32001,
            content_type='application/json',
        )
        request.META.pop('CONTENT_LENGTH', None)
        from home.views import chat_assistant

        response = chat_assistant(request)

        self.assertEqual(response.status_code, 413)

    @patch.dict('os.environ', {'OPENROUTER_API_KEY': 'test-key'})
    @patch('home.views.requests.post')
    def test_chat_streams_nvidia_nemotron_response(self, post_request):
        post_request.return_value = Mock(
            ok=True,
            status_code=200,
            iter_lines=Mock(return_value=[
                b'data: {"choices":[{"delta":{"content":"A trendline "}}]}',
                b'data: {"choices":[{"delta":{"content":"connects price swings."}}]}',
                b'data: [DONE]',
            ]),
            close=Mock(),
        )

        response = self.post_messages([{'role': 'user', 'content': 'What is a trendline?'}])

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.streaming)
        self.assertEqual(response['Content-Type'], 'text/event-stream; charset=utf-8')
        events = self.response_events(response)
        self.assertEqual(events, [
            {'type': 'delta', 'text': 'A trendline '},
            {'type': 'delta', 'text': 'connects price swings.'},
            {'type': 'done'},
        ])
        request_payload = post_request.call_args.kwargs['json']
        self.assertEqual(request_payload['model'], 'nvidia/nemotron-3.5-super-vl:free')
        self.assertTrue(request_payload['stream'])
        self.assertEqual(request_payload['messages'][-1]['content'], 'What is a trendline?')
        self.assertEqual(request_payload['messages'][0]['role'], 'system')
        self.assertEqual(post_request.call_args.kwargs['headers']['Authorization'], 'Bearer test-key')
        self.assertTrue(post_request.call_args.kwargs['stream'])
        post_request.return_value.close.assert_called_once()

    @patch.dict('os.environ', {}, clear=True)
    @patch('home.views.requests.post')
    def test_chat_reports_missing_server_key_without_calling_provider(self, post_request):
        request = RequestFactory().post(
            '/api/chat/',
            data=json.dumps({
                'messages': [{'role': 'user', 'content': 'Explain leverage.'}],
            }),
            content_type='application/json',
        )
        from home.views import chat_assistant

        response = chat_assistant(request)

        self.assertEqual(response.status_code, 503)
        post_request.assert_not_called()

    @patch.dict('os.environ', {'OPENROUTER_API_KEY': 'test-key'})
    @patch('home.views.requests.post')
    def test_chat_reports_malformed_stream_without_empty_success(self, post_request):
        post_request.return_value = Mock(
            ok=True,
            status_code=200,
            iter_lines=Mock(return_value=[
                b'data: {"choices":[null]}',
                b'data: [DONE]',
            ]),
            close=Mock(),
        )

        response = self.post_messages([{'role': 'user', 'content': 'What is leverage?'}])

        self.assertEqual(response.status_code, 200)
        events = self.response_events(response)
        self.assertEqual(events[0]['type'], 'error')
        self.assertIn('empty response', events[0]['message'])
