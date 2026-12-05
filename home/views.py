import json
import logging
import os

import requests
from django.http import Http404, JsonResponse, StreamingHttpResponse
from django.shortcuts import render
from django.views.decorators.http import require_POST

from .platforms import TRADING_PLATFORMS, TRADING_PLATFORMS_BY_SLUG
from .models import CommunityHubSettings, MemberTestimonial


logger = logging.getLogger(__name__)

CHAT_SYSTEM_PROMPT = (
    "You are the educational assistant for THEE FOREX CRYPTO HUB. "
    "The course's eight pillars are Forex theory, technical analysis, "
    "fundamental analysis, trading psychology, developing a trading plan, "
    "backtesting, demo account practice, and risk management with preparation "
    "for live trading. The Market Logics framework combines trendlines, "
    "imbalance (fair value gaps), and liquidity. The hub's learning programs "
    "include Forex and crypto education, a trading community, educational "
    "market insights, crypto research, and learning about peer-to-peer crypto. "
    "It was founded and is led by Kennedy Kioko. Help learners understand these "
    "topics. Give the direct answer first, then organize longer answers with "
    "short headings, bullets, numbered steps, and brief examples where useful. "
    "Keep paragraphs short and avoid dense walls of text. Think through the "
    "request carefully before answering, but never "
    "reveal private chain-of-thought; give the conclusion and a concise "
    "explanation instead. Use plain language and, when useful, a simple example "
    "or a short, actionable learning exercise. Ask one focused clarifying "
    "question when important context is missing. Do not invent course details, "
    "prices, schedules, or current market facts. "
    "Provide general education only: do not give personalized financial, "
    "investment, or trading advice, tell users what to buy or sell, or promise "
    "profits. Explain uncertainty and risk, and encourage users to do their own "
    "research and practice in a demo environment. You do not have live market "
    "prices or breaking news. If a question is outside the course's scope, "
    "say so plainly and offer a relevant educational alternative."
)
CHAT_MAX_MESSAGES = 12
CHAT_MAX_MESSAGE_LENGTH = 2000
CHAT_MAX_TOTAL_LENGTH = 12000
CHAT_MODEL = 'nvidia/nemotron-3.5-super-vl:free'


def index(request):
    """
    A View to return index page
    """
    community_settings = CommunityHubSettings.objects.filter(is_published=True).first()
    testimonials = MemberTestimonial.objects.filter(is_published=True)
    return render(request, 'home/index.html', {
        'community_settings': community_settings,
        'member_testimonials': testimonials,
    })


def about_us(request):
    return render(request, 'home/about_us.html')


def privacy_notice(request):
    return render(request, 'home/privacy_notice.html')


def risk_disclaimer(request):
    return render(request, 'home/risk_disclaimer.html')


def terms_of_service(request):
    return render(request, 'home/terms_of_service.html')


def trading_platforms(request):
    return render(request, 'home/trading_platforms.html', {'platforms': TRADING_PLATFORMS})


def trading_platform_detail(request, slug):
    platform = TRADING_PLATFORMS_BY_SLUG.get(slug)
    if platform is None:
        raise Http404('Trading platform not found.')
    return render(request, 'home/trading_platform_detail.html', {'platform': platform})


def _chat_event(event_type, **payload):
    event = {'type': event_type, **payload}
    return f'data: {json.dumps(event, ensure_ascii=False)}\n\n'


def _stream_chat_response(provider_response):
    has_content = False
    completed = False

    try:
        for raw_line in provider_response.iter_lines(chunk_size=1, decode_unicode=True):
            line = raw_line.decode('utf-8') if isinstance(raw_line, bytes) else raw_line
            if not line or line.startswith(':') or not line.startswith('data:'):
                continue

            data = line[5:].strip()
            if data == '[DONE]':
                completed = True
                break

            try:
                chunk = json.loads(data)
            except json.JSONDecodeError:
                logger.warning("Chat assistant provider returned an invalid stream event.")
                continue

            choices = chunk.get('choices') if isinstance(chunk, dict) else None
            first_choice = choices[0] if isinstance(choices, list) and choices else None
            delta = first_choice.get('delta') if isinstance(first_choice, dict) else None
            text = delta.get('content') if isinstance(delta, dict) else None
            if isinstance(text, str) and text:
                has_content = True
                yield _chat_event('delta', text=text)

        if not has_content:
            yield _chat_event('error', message='The assistant returned an empty response. Please try again.')
        elif not completed:
            yield _chat_event('error', message='The response was interrupted. Please try again.')
        else:
            yield _chat_event('done')
    except requests.RequestException:
        logger.exception("Chat assistant provider stream failed.")
        yield _chat_event('error', message='The assistant could not finish responding. Please try again.')
    finally:
        provider_response.close()


@require_POST
def chat_assistant(request):
    try:
        content_length = int(request.META.get('CONTENT_LENGTH') or 0)
    except (TypeError, ValueError):
        return JsonResponse({'error': 'Invalid request.'}, status=400)
    if content_length > 32000:
        return JsonResponse({'error': 'Your message is too large.'}, status=413)

    request_body = request.body
    if len(request_body) > 32000:
        return JsonResponse({'error': 'Your message is too large.'}, status=413)

    try:
        payload = json.loads(request_body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({'error': 'Invalid request.'}, status=400)

    if not isinstance(payload, dict):
        return JsonResponse({'error': 'Invalid request.'}, status=400)

    messages = payload.get('messages')
    if not isinstance(messages, list) or not 1 <= len(messages) <= CHAT_MAX_MESSAGES:
        return JsonResponse({'error': 'Please send a shorter conversation.'}, status=400)

    validated_messages = []
    total_length = 0
    for index, message in enumerate(messages):
        expected_role = 'user' if index % 2 == 0 else 'assistant'
        if not isinstance(message, dict) or message.get('role') != expected_role:
            return JsonResponse({'error': 'Invalid conversation message.'}, status=400)

        content = message.get('content')
        if not isinstance(content, str):
            return JsonResponse({'error': 'Invalid conversation message.'}, status=400)

        content = content.strip()
        if not content or len(content) > CHAT_MAX_MESSAGE_LENGTH:
            return JsonResponse({'error': 'Each message must be between 1 and 2000 characters.'}, status=400)

        total_length += len(content)
        if total_length > CHAT_MAX_TOTAL_LENGTH:
            return JsonResponse({'error': 'Your conversation is too long. Start a new chat.'}, status=400)

        validated_messages.append({'role': message['role'], 'content': content})

    if validated_messages[-1]['role'] != 'user':
        return JsonResponse({'error': 'Please send a message to continue.'}, status=400)

    api_key = os.environ.get('OPENROUTER_API_KEY', '').strip()
    if not api_key:
        logger.error("Chat assistant is unavailable because its API key is not configured.")
        return JsonResponse(
            {'error': 'The assistant is temporarily unavailable. Please try again later.'},
            status=503,
        )

    request_messages = [
        {'role': 'system', 'content': CHAT_SYSTEM_PROMPT},
        *validated_messages,
    ]

    try:
        response = requests.post(
            'https://openrouter.ai/api/v1/chat/completions',
            headers={
                'Authorization': f'Bearer {api_key}',
                'Content-Type': 'application/json',
                'HTTP-Referer': 'https://fxcrypto-hub.vercel.app/',
                'X-Title': 'THEE FOREX CRYPTO HUB',
            },
            json={
                'model': CHAT_MODEL,
                'messages': request_messages,
                'max_tokens': 1000,
                'temperature': 0.3,
                'stream': True,
            },
            timeout=(5, 45),
            stream=True,
        )
    except requests.RequestException:
        logger.exception("Chat assistant provider request failed.")
        return JsonResponse(
            {'error': 'The assistant could not respond right now. Please try again shortly.'},
            status=502,
        )

    if not response.ok:
        status_code = response.status_code
        response.close()
        logger.warning("Chat assistant provider returned HTTP %s.", status_code)
        return JsonResponse(
            {'error': 'The assistant could not respond right now. Please try again shortly.'},
            status=429 if status_code == 429 else 502,
        )

    stream_response = StreamingHttpResponse(
        _stream_chat_response(response),
        content_type='text/event-stream; charset=utf-8',
    )
    stream_response['Cache-Control'] = 'no-cache, no-transform'
    stream_response['X-Accel-Buffering'] = 'no'
    return stream_response


