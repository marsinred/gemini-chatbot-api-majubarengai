const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');

// Conversation state to send to backend
const conversation = [];

form.addEventListener('submit', onSubmit);

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function stripMarkdown(text) {
  if (!text) return text;
  // Remove fenced code blocks ``` ```
  text = text.replace(/```[\s\S]*?```/g, (m) => m.replace(/```/g, ''));
  // Inline code `code`
  text = text.replace(/`([^`]+)`/g, '$1');
  // Bold **text** and __text__
  text = text.replace(/\*\*(.*?)\*\*/g, '$1');
  text = text.replace(/__(.*?)__/g, '$1');
  // Italic *text* and _text_
  text = text.replace(/\*(.*?)\*/g, '$1');
  text = text.replace(/_(.*?)_/g, '$1');
  // Remove remaining stray asterisks (but keep multiplication-like expressions)
  // Only remove solitary asterisks that surround spaces or line boundaries
  text = text.replace(/(^|\s)\*(?=\s|$)/g, '$1');
  text = text.replace(/(^|\s)\*(?=\S)/g, '$1');
  return text;
}

function createMessageEl(sender, text, { isTemp = false } = {}) {
  const el = document.createElement('div');
  el.classList.add('message', sender);
  if (isTemp) el.dataset.temp = '1';
  el.innerHTML = escapeHTML(text).replace(/\n/g, '<br>');
  chatBox.appendChild(el);
  chatBox.scrollTop = chatBox.scrollHeight;
  return el;
}

function setControlsDisabled(disabled) {
  input.disabled = disabled;
  const btn = form.querySelector('button[type="submit"]');
  if (btn) btn.disabled = disabled;
}

async function onSubmit(e) {
  e.preventDefault();
  const userMessage = input.value.trim();
  if (!userMessage) return;

  // Add user message to UI and conversation
  createMessageEl('user', userMessage);
  conversation.push({ role: 'user', text: userMessage });
  input.value = '';
  setControlsDisabled(true);

  // Temporary thinking message (will be replaced)
  const tempEl = createMessageEl('bot', 'Thinking...', { isTemp: true });

  // Prepare payload according to backend spec
  const payload = { conversation: [...conversation] };

  const controller = new AbortController();
  const TIMEOUT_MS = 30000;
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) throw new Error('Server responded with ' + res.status);

    const json = await res.json();
    const result = json && typeof json.result === 'string' ? json.result.trim() : null;

    // Treat backend placeholder or empty result as no valid response
    if (!result || /thinking/i.test(result) || /dummy/i.test(result)) {
      tempEl.textContent = 'Sorry, no response received.';
    } else {
      // Clean markdown-like markup from model response for a professional look
      const cleaned = stripMarkdown(result);
      tempEl.innerHTML = escapeHTML(cleaned).replace(/\n/g, '<br>');
      delete tempEl.dataset.temp;
      conversation.push({ role: 'model', text: cleaned });
    }
  } catch (err) {
    clearTimeout(timeout);
    console.error('Chat request failed:', err);
    if (err.name === 'AbortError') {
      tempEl.textContent = 'Request timed out.';
    } else {
      tempEl.textContent = 'Failed to get response from server.';
    }
  } finally {
    setControlsDisabled(false);
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}
