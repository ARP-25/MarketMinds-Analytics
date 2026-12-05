(() => {
    const toggle = document.getElementById('contactToggle');
    const options = document.getElementById('contactOptions');
    const openAssistant = document.getElementById('openAssistant');
    const panel = document.getElementById('assistantPanel');
    const closeAssistant = document.getElementById('closeAssistant');
    const form = document.getElementById('assistantForm');
    const input = document.getElementById('assistantInput');
    const messageList = document.getElementById('assistantMessages');

    if (!toggle || !options || !openAssistant || !panel || !closeAssistant || !form || !input || !messageList) {
        return;
    }

    let conversation = [];

    function setOptionsOpen(isOpen) {
        options.hidden = !isOpen;
        options.setAttribute('aria-hidden', String(!isOpen));
        toggle.setAttribute('aria-expanded', String(isOpen));
    }

    function addMessage(text, sender) {
        const message = document.createElement('div');
        message.className = `assistant-message assistant-message-${sender}`;
        message.textContent = text;
        messageList.appendChild(message);
        messageList.scrollTop = messageList.scrollHeight;
        return message;
    }

    toggle.addEventListener('click', () => {
        panel.hidden = true;
        setOptionsOpen(options.hidden);
    });

    openAssistant.addEventListener('click', () => {
        setOptionsOpen(false);
        panel.hidden = false;
        input.focus();
    });

    closeAssistant.addEventListener('click', () => {
        panel.hidden = true;
        toggle.focus();
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            const shouldReturnFocus = !options.hidden || !panel.hidden;
            setOptionsOpen(false);
            panel.hidden = true;
            if (shouldReturnFocus) {
                toggle.focus();
            }
        }
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const userMessage = input.value.trim();
        if (!userMessage || userMessage.length > 2000) {
            return;
        }

        addMessage(userMessage, 'user');
        input.value = '';
        input.disabled = true;
        form.querySelector('button[type="submit"]').disabled = true;
        const pendingMessage = addMessage('Thinking...', 'bot');

        const previousMessages = conversation.slice(-11);
        let totalLength = userMessage.length + previousMessages.reduce(
            (total, message) => total + message.content.length,
            0
        );
        while (previousMessages.length && totalLength > 10000) {
            totalLength -= previousMessages.shift().content.length;
        }
        const requestMessages = [
            ...previousMessages,
            { role: 'user', content: userMessage },
        ];

        try {
            const csrfToken = form.querySelector('[name="csrfmiddlewaretoken"]').value;
            const response = await fetch(form.action, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': csrfToken,
                },
                body: JSON.stringify({ messages: requestMessages }),
            });
            const result = await response.json();
            if (!response.ok || typeof result.reply !== 'string') {
                throw new Error(result.error || 'The assistant could not respond right now.');
            }

            pendingMessage.remove();
            addMessage(result.reply, 'bot');
            conversation = [
                ...requestMessages,
                { role: 'assistant', content: result.reply },
            ].slice(-12);
        } catch (error) {
            pendingMessage.textContent = error.message || 'The assistant could not respond right now. Please try again.';
            pendingMessage.classList.add('assistant-message-error');
        } finally {
            input.disabled = false;
            form.querySelector('button[type="submit"]').disabled = false;
            input.focus();
        }
    });
})();
