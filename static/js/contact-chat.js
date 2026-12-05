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
        message.textContent = text;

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

    function setTheme(theme) {
        if (theme === 'light' || theme === 'dark') {
            panel.dataset.theme = theme;
        } else {
            delete panel.dataset.theme;
        }

        const activeTheme = theme || (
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
        const timeoutId = window.setTimeout(() => controller.abort(), 35000);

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

            let result;
            try {
                result = await response.json();
            } catch (error) {
                result = null;
            }

            if (!response.ok || !result || typeof result.reply !== 'string' || !result.reply.trim()) {
                const errorMessage = response.status === 429
                    ? 'The assistant is receiving a lot of requests. Please wait a moment and try again.'
                    : result && typeof result.error === 'string'
                        ? result.error
                        : 'The assistant could not respond right now. Please try again.';
                throw new Error(errorMessage);
            }

            pendingMessage.remove();
            addMessage(result.reply.trim(), 'bot');
            conversation = [...requestMessages, { role: 'assistant', content: result.reply.trim() }].slice(-12);
        } catch (error) {
            pendingMessage.remove();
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
