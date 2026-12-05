(() => {
    const toggle = document.getElementById('contactToggle');
    const options = document.getElementById('contactOptions');
    const openAssistant = document.getElementById('openAssistant');
    const panel = document.getElementById('assistantPanel');
    const closeAssistant = document.getElementById('closeAssistant');
    const themeButton = document.getElementById('assistantTheme');
    const clearButton = document.getElementById('clearAssistant');
    const suggestions = document.getElementById('assistantSuggestions');
    const form = document.getElementById('assistantForm');
    const input = document.getElementById('assistantInput');
    const characterCount = document.getElementById('assistantCharacterCount');
    const messageList = document.getElementById('assistantMessages');

    if (
        !toggle || !options || !openAssistant || !panel || !closeAssistant
        || !themeButton || !clearButton || !suggestions || !form || !input
        || !characterCount || !messageList
    ) {
        return;
    }

    const welcomeMessage = 'Hi! I can help explain our Forex and crypto course, Market Logics, and learning programs. I can’t provide personal financial advice or live market prices.';
    const submitButton = form.querySelector('button[type="submit"]');
    const csrfInput = form.querySelector('[name="csrfmiddlewaretoken"]');
    let conversation = [];
    let isSending = false;
    let panelCloseTimer = null;

    function setOptionsOpen(isOpen) {
        options.hidden = !isOpen;
        options.setAttribute('aria-hidden', String(!isOpen));
        toggle.setAttribute(
            'aria-expanded',
            String(isOpen || (!panel.hidden && !panel.classList.contains('is-closing')))
        );
    }

    function addMessage(text, sender, optionsForMessage = {}) {
        const message = document.createElement('div');
        message.className = `assistant-message assistant-message-${sender}`;
        const content = document.createElement('div');
        content.className = 'assistant-message-content';
        if (sender === 'bot') {
            renderMarkdown(content, text);
        } else {
            content.textContent = text;
        }
        message.appendChild(content);

        if (optionsForMessage.retry) {
            message.setAttribute('role', 'alert');
            const retryButton = document.createElement('button');
            retryButton.className = 'assistant-retry';
            retryButton.type = 'button';
            retryButton.textContent = 'Try again';
            retryButton.addEventListener('click', () => {
                message.remove();
                sendMessage(optionsForMessage.retry, true);
            });
            message.appendChild(retryButton);
        }

        messageList.appendChild(message);
        messageList.scrollTop = messageList.scrollHeight;
        return message;
    }

    function appendInlineMarkdown(parent, text) {
        const pattern = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*\*(.+?)\*\*|__(.+?)__|`([^`\n]+)`|\*([^*\n]+)\*|_([^_\n]+)_/g;
        let lastIndex = 0;

        for (const match of text.matchAll(pattern)) {
            parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
            if (match[1]) {
                let url;
                try {
                    url = new URL(match[2]);
                } catch (error) {
                    url = null;
                }

                if (url && (url.protocol === 'https:' || url.protocol === 'http:')) {
                    const link = document.createElement('a');
                    link.className = 'assistant-markdown-link';
                    link.href = url.href;
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                    link.textContent = match[1];
                    parent.appendChild(link);
                } else {
                    parent.appendChild(document.createTextNode(match[0]));
                }
            } else {
                const elementName = match[3] || match[4]
                    ? 'strong'
                    : match[5]
                        ? 'code'
                        : 'em';
                const element = document.createElement(elementName);
                element.textContent = match[3] || match[4] || match[5] || match[6] || match[7];
                parent.appendChild(element);
            }
            lastIndex = match.index + match[0].length;
        }

        parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    function renderMarkdown(container, markdown) {
        container.replaceChildren();
        const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
        let paragraph = [];
        let list = null;
        let codeLines = null;

        function flushParagraph() {
            if (!paragraph.length) {
                return;
            }
            const element = document.createElement('p');
            appendInlineMarkdown(element, paragraph.join(' '));
            container.appendChild(element);
            paragraph = [];
        }

        function flushList() {
            list = null;
        }

        function appendCodeBlock() {
            const pre = document.createElement('pre');
            const code = document.createElement('code');
            code.textContent = codeLines.join('\n');
            pre.appendChild(code);
            container.appendChild(pre);
            codeLines = null;
        }

        for (const line of lines) {
            if (codeLines !== null) {
                if (/^```/.test(line)) {
                    appendCodeBlock();
                } else {
                    codeLines.push(line);
                }
                continue;
            }

            if (/^```/.test(line)) {
                flushParagraph();
                flushList();
                codeLines = [];
                continue;
            }

            if (!line.trim()) {
                flushParagraph();
                flushList();
                continue;
            }

            const heading = line.match(/^(#{1,3})\s+(.+)$/);
            if (heading) {
                flushParagraph();
                flushList();
                const element = document.createElement(heading[1].length === 1 ? 'h3' : 'h4');
                appendInlineMarkdown(element, heading[2]);
                container.appendChild(element);
                continue;
            }

            const item = line.match(/^\s*(?:[-*]\s+|\d+[.)]\s+)(.+)$/);
            if (item) {
                flushParagraph();
                const listType = /^\s*\d/.test(line) ? 'ol' : 'ul';
                if (!list || list.tagName.toLowerCase() !== listType) {
                    flushList();
                    list = document.createElement(listType);
                    container.appendChild(list);
                }
                const listItem = document.createElement('li');
                appendInlineMarkdown(listItem, item[1]);
                list.appendChild(listItem);
                continue;
            }

            flushList();
            paragraph.push(line);
        }

        flushParagraph();
        flushList();
        if (codeLines !== null) {
            appendCodeBlock();
        }
    }

    async function readAssistantStream(response, onDelta) {
        if (!response.body || typeof response.body.getReader !== 'function') {
            throw new Error('Your browser could not read the assistant response. Please try again.');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let completed = false;
        let reply = '';

        function processEvent(eventText) {
            const data = eventText
                .split('\n')
                .filter((line) => line.startsWith('data:'))
                .map((line) => line.slice(5).trim())
                .join('\n');
            if (!data) {
                return;
            }

            let event;
            try {
                event = JSON.parse(data);
            } catch (error) {
                throw new Error('The assistant sent an unreadable response. Please try again.');
            }

            if (!event || typeof event !== 'object') {
                throw new Error('The assistant sent an unreadable response. Please try again.');
            }

            if (event.type === 'delta' && typeof event.text === 'string') {
                reply += event.text;
                onDelta(reply);
            } else if (event.type === 'error') {
                throw new Error(typeof event.message === 'string'
                    ? event.message
                    : 'The assistant could not finish responding. Please try again.');
            } else if (event.type === 'done') {
                completed = true;
            }
        }

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (value) {
                    buffer += decoder.decode(value, { stream: !done });
                }
                buffer = buffer.replace(/\r\n/g, '\n');

                let boundary = buffer.indexOf('\n\n');
                while (boundary !== -1) {
                    processEvent(buffer.slice(0, boundary));
                    buffer = buffer.slice(boundary + 2);
                    boundary = buffer.indexOf('\n\n');
                }

                if (done) {
                    if (buffer.trim()) {
                        processEvent(buffer);
                    }
                    break;
                }
            }
        } finally {
            reader.releaseLock();
        }

        if (!completed || !reply.trim()) {
            throw new Error('The response ended before the assistant finished. Please try again.');
        }
        return reply.trim();
    }

    function setTheme(theme) {
        if (theme === 'light' || theme === 'dark') {
            panel.dataset.theme = theme;
        } else {
            delete panel.dataset.theme;
        }

        const activeTheme = theme || document.documentElement.dataset.theme || (
            window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
        );
        const nextTheme = activeTheme === 'dark' ? 'light' : 'dark';
        const label = `Switch to ${nextTheme} mode`;
        themeButton.setAttribute('aria-label', label);
        themeButton.title = label;
        themeButton.innerHTML = activeTheme === 'dark'
            ? '<i class="fa-solid fa-sun" aria-hidden="true"></i>'
            : '<i class="fa-solid fa-moon" aria-hidden="true"></i>';
    }

    function getSavedTheme() {
        try {
            const savedTheme = window.localStorage.getItem('assistantTheme');
            return savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : null;
        } catch (error) {
            return null;
        }
    }

    function openPanel() {
        if (panelCloseTimer) {
            window.clearTimeout(panelCloseTimer);
            panelCloseTimer = null;
        }
        panel.classList.remove('is-closing');
        panel.hidden = false;
        panel.inert = false;
        panel.setAttribute('aria-hidden', 'false');
        toggle.setAttribute('aria-expanded', 'true');
    }

    function closePanel(restoreFocus = false) {
        if (panel.hidden) {
            return;
        }
        panel.classList.add('is-closing');
        panel.inert = true;
        panel.setAttribute('aria-hidden', 'true');
        toggle.setAttribute('aria-expanded', String(!options.hidden));
        if (panelCloseTimer) {
            window.clearTimeout(panelCloseTimer);
        }
        panelCloseTimer = window.setTimeout(() => {
            panel.hidden = true;
            panel.classList.remove('is-closing');
            panelCloseTimer = null;
            if (restoreFocus) {
                toggle.focus();
            }
        }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 170);
    }

    function setInputState() {
        const hasText = input.value.trim().length > 0;
        submitButton.disabled = isSending || !hasText;
        input.disabled = isSending;
        clearButton.disabled = isSending;
        characterCount.textContent = `${input.value.length} / ${input.maxLength}`;
    }

    function buildRequestMessages(userMessage) {
        const history = conversation.slice(-10);
        let contextLength = history.reduce((total, message) => total + message.content.length, 0);
        while (history.length && contextLength + userMessage.length > 10000) {
            contextLength -= history.shift().content.length;
        }
        return [...history, { role: 'user', content: userMessage }];
    }

    async function sendMessage(rawMessage, isRetry = false) {
        const userMessage = rawMessage.trim();
        if (!userMessage || userMessage.length > input.maxLength || isSending) {
            return;
        }

        if (!isRetry) {
            addMessage(userMessage, 'user');
            input.value = '';
            suggestions.hidden = true;
        }

        const requestMessages = buildRequestMessages(userMessage);
        const pendingMessage = document.createElement('div');
        pendingMessage.className = 'assistant-message assistant-message-bot';
        pendingMessage.setAttribute('role', 'status');
        pendingMessage.setAttribute('aria-label', 'Assistant is thinking');
        pendingMessage.innerHTML = 'Thinking <span class="assistant-thinking" aria-hidden="true"><span></span><span></span><span></span></span>';
        messageList.appendChild(pendingMessage);
        messageList.scrollTop = messageList.scrollHeight;

        isSending = true;
        messageList.setAttribute('aria-busy', 'true');
        setInputState();
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 60000);
        let responseMessage = null;
        let responseContent = null;

        try {
            if (!csrfInput) {
                throw new Error('This page could not verify the chat request. Refresh the page and try again.');
            }

            const response = await fetch(form.action, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': csrfInput.value,
                },
                body: JSON.stringify({ messages: requestMessages }),
                signal: controller.signal,
            });

            if (!response.ok) {
                let result = null;
                try {
                    result = await response.json();
                } catch (error) {
                    result = null;
                }
                const errorMessage = response.status === 429
                    ? 'The assistant is receiving a lot of requests. Please wait a moment and try again.'
                    : result && typeof result.error === 'string'
                        ? result.error
                        : 'The assistant could not respond right now. Please try again.';
                throw new Error(errorMessage);
            }

            const reply = await readAssistantStream(response, (text) => {
                if (!responseMessage) {
                    pendingMessage.remove();
                    responseMessage = document.createElement('div');
                    responseMessage.className = 'assistant-message assistant-message-bot assistant-message-streaming';
                    responseContent = document.createElement('div');
                    responseContent.className = 'assistant-message-content';
                    const cursor = document.createElement('span');
                    cursor.className = 'assistant-stream-cursor';
                    cursor.setAttribute('aria-hidden', 'true');
                    cursor.textContent = '▋';
                    responseMessage.append(responseContent, cursor);
                    messageList.appendChild(responseMessage);
                }
                renderMarkdown(responseContent, text);
                messageList.scrollTop = messageList.scrollHeight;
            });
            responseMessage.classList.remove('assistant-message-streaming');
            responseMessage.querySelector('.assistant-stream-cursor').remove();
            conversation = [...requestMessages, { role: 'assistant', content: reply }].slice(-12);
        } catch (error) {
            pendingMessage.remove();
            if (responseMessage) {
                responseMessage.remove();
            }
            const message = error.name === 'AbortError'
                ? 'That took too long. Check your connection and try again.'
                : error.message || 'The assistant could not respond right now. Please try again.';
            addMessage(message, 'error', { retry: userMessage });
        } finally {
            window.clearTimeout(timeoutId);
            isSending = false;
            messageList.setAttribute('aria-busy', 'false');
            setInputState();
            if (!panel.hidden && !panel.inert) {
                input.focus();
            }
        }
    }

    toggle.addEventListener('click', () => {
        if (!panel.hidden) {
            closePanel();
            setOptionsOpen(false);
            return;
        }
        setOptionsOpen(options.hidden);
    });

    openAssistant.addEventListener('click', () => {
        setOptionsOpen(false);
        openPanel();
        input.focus();
    });

    closeAssistant.addEventListener('click', () => closePanel(true));

    themeButton.addEventListener('click', () => {
        const currentTheme = panel.dataset.theme || (
            window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
        );
        const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
        setTheme(nextTheme);
        try {
            window.localStorage.setItem('assistantTheme', nextTheme);
        } catch (error) {
            // The theme still applies for this page when storage is unavailable.
        }
    });

    clearButton.addEventListener('click', () => {
        conversation = [];
        messageList.replaceChildren();
        addMessage(welcomeMessage, 'bot');
        suggestions.hidden = false;
        input.value = '';
        setInputState();
        input.focus();
    });

    suggestions.addEventListener('click', (event) => {
        const suggestion = event.target.closest('.assistant-suggestion');
        if (suggestion) {
            sendMessage(suggestion.textContent);
        }
    });

    input.addEventListener('input', setInputState);
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (!panel.dataset.theme) {
            setTheme(null);
        }
    });
    window.addEventListener('site-theme-change', (event) => {
        if (!panel.dataset.theme && event.detail && event.detail.theme) {
            setTheme(event.detail.theme);
        }
    });
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        sendMessage(input.value);
    });

    document.addEventListener('click', (event) => {
        if (!event.target.closest('.contact-widget')) {
            setOptionsOpen(false);
            if (!panel.hidden) {
                closePanel();
            }
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && (!options.hidden || !panel.hidden)) {
            setOptionsOpen(false);
            closePanel(true);
            toggle.focus();
        }
    });

    setTheme(getSavedTheme());
    setInputState();
})();
