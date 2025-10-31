// Popup Script
let currentTheme = 'light';
let chatHistory = [];

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  loadTheme();
  setupEventListeners();
  loadChatHistory();
});

// Load Theme
function loadTheme() {
  chrome.storage.local.get(['theme'], (result) => {
    currentTheme = result.theme || 'light';
    applyTheme(currentTheme);
  });
}

// Apply Theme
function applyTheme(theme) {
  if (theme === 'dark') {
    document.body.classList.add('dark-theme');
    document.getElementById('themeToggle').textContent = '☀️';
  } else {
    document.body.classList.remove('dark-theme');
    document.getElementById('themeToggle').textContent = '🌙';
  }
}

// Setup Event Listeners
function setupEventListeners() {
  // Settings Button
  document.getElementById('settingsBtn').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Theme Toggle
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);
  
  // Clear Chat Button
  document.getElementById('clearChatBtn').addEventListener('click', clearChat);
  
  // Send Button
  document.getElementById('sendBtn').addEventListener('click', handleSend);
  
  // Input Enter Key
  document.getElementById('userInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });
  
  // Voice Button
  document.getElementById('voiceBtn').addEventListener('click', toggleVoice);
  
  // Quick Action Buttons
  document.querySelectorAll('.quick-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const command = e.target.dataset.command;
      handleQuickAction(command);
    });
  });
  
  // Auto-resize textarea
  document.getElementById('userInput').addEventListener('input', autoResizeTextarea);
}

// Toggle Theme
function toggleTheme() {
  currentTheme = currentTheme === 'light' ? 'dark' : 'light';
  applyTheme(currentTheme);
  chrome.storage.local.set({ theme: currentTheme });
}

// Handle Send
async function handleSend() {
  const input = document.getElementById('userInput');
  const message = input.value.trim();
  
  if (!message) return;
  
  // Clear input
  input.value = '';
  autoResizeTextarea();
  
  // Add user message
  addMessage(message, 'user');
  
  // Show loading
  const loadingId = addLoadingMessage();
  
  // Process command
  try {
    updateStatus('Processing message...');
    
    // Detect command type from message
    let commandType = 'chat'; // default to chat
    let text = message;
    let options = {};
    
    // Simple command detection
    if (message.toLowerCase().startsWith('summarize')) {
      commandType = 'summarize';
      text = message.replace(/^summarize\s*/i, '');
    } else if (message.toLowerCase().startsWith('translate')) {
      commandType = 'translate';
      const match = message.match(/^translate\s+(?:to\s+)?(\w+)\s+(.+)$/i);
      if (match) {
        text = match[2];
        options.targetLang = match[1];
      }
    } else if (message.toLowerCase().includes('grammar') || message.toLowerCase().includes('proofread')) {
      commandType = 'grammar';
      text = message.replace(/(?:check\s+)?grammar|proofread/i, '').trim();
    } else if (message.toLowerCase().includes('rewrite') || message.toLowerCase().includes('rephrase')) {
      commandType = 'rephrase';
      text = message.replace(/(?:please\s+)?(?:rewrite|rephrase)/i, '').trim();
    }
    
    updateStatus(`Processing: ${commandType}...`);
    
    const response = await chrome.runtime.sendMessage({
      action: 'processAI',
      command: commandType,
      text: text,
      options: options
    });
    
    // Remove loading
    removeMessage(loadingId);
    
    if (response.success) {
      addMessage(response.result, 'assistant');
      speakText(response.result);
      updateStatus('Ready');
    } else {
      addMessage(`Error: ${response.error}`, 'assistant');
      updateStatus('Error occurred');
    }
  } catch (error) {
    removeMessage(loadingId);
    addMessage(`Error: ${error.message}`, 'assistant');
    updateStatus('Error occurred');
  }
  
  saveChatHistory();
}

// Handle Quick Actions
async function handleQuickAction(command) {
  updateStatus(`Processing ${command}...`);
  
  try {
    // Get active tab content
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    let text = '';
    if (command === 'summarize') {
      // Inject script to get page content
      const result = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        function: () => document.body.innerText.substring(0, 2000)
      });
      text = result[0].result;
    } else {
      text = window.getSelection().toString() || 'Hello, how are you?';
    }
    
    const loadingId = addLoadingMessage();
    
    const response = await chrome.runtime.sendMessage({
      action: 'processAI',
      command: command,
      text: text,
      options: command === 'translate' ? { targetLang: 'es' } : {}
    });
    
    removeMessage(loadingId);
    
    if (response.success) {
      addMessage(`${command.toUpperCase()} Result:`, 'user');
      addMessage(response.result, 'assistant');
      speakText(response.result);
      updateStatus('Ready');
    } else {
      addMessage(`Error: ${response.error}`, 'assistant');
      updateStatus('Error occurred');
    }
  } catch (error) {
    addMessage(`Error: ${error.message}`, 'assistant');
    updateStatus('Error occurred');
  }
  
  saveChatHistory();
}

// Add Message to Chat
function addMessage(text, sender) {
  const container = document.getElementById('chatContainer');
  
  // Remove welcome message if exists
  const welcome = container.querySelector('.welcome-message');
  if (welcome) {
    welcome.remove();
  }
  
  const messageDiv = document.createElement('div');
  messageDiv.className = `message message-${sender}`;
  messageDiv.dataset.timestamp = Date.now();
  
  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';
  contentDiv.textContent = text;
  
  messageDiv.appendChild(contentDiv);
  container.appendChild(messageDiv);
  
  // Scroll to bottom
  container.scrollTop = container.scrollHeight;
  
  // Add to history
  chatHistory.push({ text, sender, timestamp: Date.now() });
  
  return messageDiv.dataset.timestamp;
}

// Add Loading Message
function addLoadingMessage() {
  const container = document.getElementById('chatContainer');
  
  const messageDiv = document.createElement('div');
  messageDiv.className = 'message message-loading';
  const timestamp = Date.now();
  messageDiv.dataset.timestamp = timestamp;
  
  messageDiv.innerHTML = `
    <span>Thinking</span>
    <div class="loading-dots">
      <span></span>
      <span></span>
      <span></span>
    </div>
  `;
  
  container.appendChild(messageDiv);
  container.scrollTop = container.scrollHeight;
  
  return timestamp;
}

// Remove Message
function removeMessage(timestamp) {
  const message = document.querySelector(`[data-timestamp="${timestamp}"]`);
  if (message) {
    message.remove();
  }
}

// Update Status
function updateStatus(text) {
  document.getElementById('statusBar').textContent = text;
}

// Auto-resize Textarea
function autoResizeTextarea() {
  const textarea = document.getElementById('userInput');
  textarea.style.height = 'auto';
  textarea.style.height = Math.min(textarea.scrollHeight, 100) + 'px';
}

// Toggle Voice
function toggleVoice() {
  const btn = document.getElementById('voiceBtn');
  
  if (btn.classList.contains('listening')) {
    stopVoiceRecognition();
  } else {
    startVoiceRecognition();
  }
}

// Start Voice Recognition
function startVoiceRecognition() {
  if (!('webkitSpeechRecognition' in window)) {
    updateStatus('Voice recognition not supported');
    return;
  }
  
  const recognition = new webkitSpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = 'en-US';
  
  const btn = document.getElementById('voiceBtn');
  
  recognition.onstart = () => {
    btn.classList.add('listening');
    updateStatus('Listening... Speak now!');
  };
  
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    document.getElementById('userInput').value = transcript;
    autoResizeTextarea();
    updateStatus('Voice input received');
  };
  
  recognition.onerror = (event) => {
    console.error('Speech recognition error:', event.error);
    updateStatus(`Voice error: ${event.error}`);
    btn.classList.remove('listening');
  };
  
  recognition.onend = () => {
    btn.classList.remove('listening');
    updateStatus('Ready');
  };
  
  recognition.start();
  window.currentRecognition = recognition;
}

// Stop Voice Recognition
function stopVoiceRecognition() {
  if (window.currentRecognition) {
    window.currentRecognition.stop();
    window.currentRecognition = null;
  }
  document.getElementById('voiceBtn').classList.remove('listening');
  updateStatus('Ready');
}

// Speak Text
function speakText(text) {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    
    // Get first sentence or first 200 chars for speaking
    const speakText = text.split(/[.!?]/)[0].substring(0, 200);
    
    const utterance = new SpeechSynthesisUtterance(speakText);
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 0.8;
    
    window.speechSynthesis.speak(utterance);
  }
}

// Save Chat History
function saveChatHistory() {
  chrome.storage.local.set({ 
    chatHistory: chatHistory.slice(-50) // Keep last 50 messages
  });
}

// Load Chat History
function loadChatHistory() {
  chrome.storage.local.get(['chatHistory'], (result) => {
    if (result.chatHistory && result.chatHistory.length > 0) {
      chatHistory = result.chatHistory;
      
      // Clear welcome message
      const container = document.getElementById('chatContainer');
      container.innerHTML = '';
      
      // Restore messages
      chatHistory.forEach(msg => {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message message-${msg.sender}`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.textContent = msg.text;
        
        messageDiv.appendChild(contentDiv);
        container.appendChild(messageDiv);
      });
      
      container.scrollTop = container.scrollHeight;
    }
  });
}

// Clear Chat History
function clearChat() {
  if (confirm('Are you sure you want to clear all chat history?')) {
    // Clear local chat history
    chatHistory = [];
    
    // Clear chat container and show welcome message
    const container = document.getElementById('chatContainer');
    container.innerHTML = `
      <div class="welcome-message">
        <h2>👋 Hey, I'm Jarvis!</h2>
        <p>Your AI-powered assistant. I can help you with:</p>
        <ul>
          <li>✍️ Writing content</li>
          <li>📝 Summarizing text</li>
          <li>🌐 Translating languages</li>
          <li>✅ Proofreading & fixing grammar</li>
          <li>🔄 Rewriting & rephrasing</li>
          <li>💬 General chat & questions</li>
        </ul>
        <p class="tip">💡 Try: "Summarize this page" or "Write an email about..."</p>
      </div>
    `;
    
    // Clear chat history in storage
    chrome.runtime.sendMessage({ action: 'clearChat' }, (response) => {
      if (response.success) {
        updateStatus('Chat history cleared');
      } else {
        updateStatus('Error clearing chat history');
      }
    });
  }
}

// Experimental features flags
// chrome://flags/#enable-experimental-web-platform-features
// chrome://flags/#enable-builtin-ai-models