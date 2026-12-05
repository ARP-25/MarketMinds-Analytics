import json
from unittest.mock import Mock, patch

from django.test import RequestFactory, SimpleTestCase


class ChatAssistantTests(SimpleTestCase):
    def post_messages(self, messages):
        return self.client.post(
            '/api/chat/',
            data=json.dumps({'messages': messages}),
            content_type='application/json',
        )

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
    def test_chat_uses_server_configured_free_router(self, post_request):
        post_request.return_value = Mock(
            ok=True,
            json=Mock(return_value={
                'choices': [{'message': {'content': 'A trendline connects price swings.'}}],
            }),
        )

        response = self.post_messages([{'role': 'user', 'content': 'What is a trendline?'}])

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'reply': 'A trendline connects price swings.'})
        request_payload = post_request.call_args.kwargs['json']
        self.assertEqual(request_payload['model'], 'openrouter/free')
        self.assertEqual(request_payload['messages'][-1]['content'], 'What is a trendline?')
        self.assertEqual(request_payload['messages'][0]['role'], 'system')
        self.assertEqual(post_request.call_args.kwargs['headers']['Authorization'], 'Bearer test-key')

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
    def test_chat_handles_malformed_provider_choice(self, post_request):
        post_request.return_value = Mock(
            ok=True,
            json=Mock(return_value={'choices': [None]}),
        )

        response = self.post_messages([{'role': 'user', 'content': 'What is leverage?'}])

        self.assertEqual(response.status_code, 502)
        self.assertIn('error', response.json())
