// Content Script - Runs on all web pages
console.log('Jarvis Content Script Loaded');

let jarvisBubble = null;
let isListening = false;

// Create Floating Voice Trigger Button
function createVoiceTrigger() {
  const trigger = document.createElement('div');
  trigger.id = 'jarvis-voice-trigger';
  trigger.innerHTML = '🎤';
  trigger.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    width: 60px;
    height: 60px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    z-index: 999999;
    box-shadow: 0 4px 20px rgba(102, 126, 234, 0.4);
    transition: all 0.3s ease;
    font-size: 24px;
  `;
  
  trigger.addEventListener('mouseenter', () => {
    trigger.style.transform = 'scale(1.1)';
  });
  
  trigger.addEventListener('mouseleave', () => {
    trigger.style.transform = 'scale(1)';
  });
  
  trigger.addEventListener('click', toggleVoiceListening);
  
  document.body.appendChild(trigger);
  return trigger;
}

// Toggle Voice Listening
function toggleVoiceListening() {
  if (isListening) {
    stopListening();
  } else {
    startListening();
  }
}

// Start Voice Recognition
function startListening() {
  isListening = true;
  const trigger = document.getElementById('jarvis-voice-trigger');
  if (trigger) {
    trigger.style.background = 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)';
    trigger.innerHTML = '🔴';
  }
  
  if (!('webkitSpeechRecognition' in window)) {
    showBubble('Voice recognition not supported in this browser.', 'error');
    stopListening();
    return;
  }
  
  const recognition = new webkitSpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = 'en-US';
  
  recognition.onstart = () => {
    showBubble('Listening... Speak now!', 'info');
  };
  
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    console.log('Voice input:', transcript);
    showBubble(`You said: "${transcript}"`, 'info');
    processVoiceCommand(transcript);
  };
  
  recognition.onerror = (event) => {
    console.error('Speech recognition error:', event.error);
    showBubble(`Error: ${event.error}`, 'error');
    stopListening();
  };
  
  recognition.onend = () => {
    stopListening();
  };
  
  recognition.start();
}

// Stop Voice Recognition
function stopListening() {
  isListening = false;
  const trigger = document.getElementById('jarvis-voice-trigger');
  if (trigger) {
    trigger.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    trigger.innerHTML = '🎤';
  }
}

// Process Voice Command
async function processVoiceCommand(text) {
  const command = parseCommand(text);
  
  if (!command) {
    showBubble('Sorry, I didn\'t understand that command.', 'error');
    speak('Sorry, I didn\'t understand that command.');
    return;
  }
  
  showBubble(`Processing: ${command.action}...`, 'info');
  
  try {
    const response = await chrome.runtime.sendMessage({
      action: 'processAI',
      command: command.action,
      text: command.text,
      options: command.options
    });
    
    if (response.success) {
      showBubble(response.result, 'success');
      speak(response.result);
    } else {
      showBubble(`Error: ${response.error}`, 'error');
      speak('Sorry, there was an error processing your request.');
    }
  } catch (error) {
    console.error('Command processing error:', error);
    showBubble('Failed to process command', 'error');
    speak('Sorry, there was an error.');
  }
}

// Parse Voice Command
function parseCommand(text) {
  const lowerText = text.toLowerCase();
  
  // Summarize patterns
  if (lowerText.includes('summarize')) {
    return {
      action: 'summarize',
      text: getPageText()
    };
  }
  
  // Translate patterns
  const translateMatch = lowerText.match(/translate.*to (\w+)/);
  if (translateMatch || lowerText.includes('translate')) {
    return {
      action: 'translate',
      text: getSelectedText() || getPageText(),
      options: { targetLang: translateMatch ? translateMatch[1].substring(0, 2) : 'es' }
    };
  }
  
  // Grammar/proofread patterns
  if (lowerText.includes('fix') || lowerText.includes('grammar') || lowerText.includes('proofread')) {
    return {
      action: 'grammar',
      text: getSelectedText() || text
    };
  }
  
  // Rewrite patterns
  if (lowerText.includes('rewrite') || lowerText.includes('rephrase')) {
    return {
      action: 'rewrite',
      text: getSelectedText() || text,
      options: { tone: lowerText.includes('professional') ? 'professional' : 'casual' }
    };
  }
  
  // Write patterns
  if (lowerText.includes('write')) {
    return {
      action: 'write',
      text: text.replace(/write/gi, '').trim()
    };
  }
  
  // Default to chat
  return {
    action: 'chat',
    text: text
  };
}

// Get Selected Text
function getSelectedText() {
  return window.getSelection().toString().trim();
}

// Get Page Text (first 1000 chars)
function getPageText() {
  const text = document.body.innerText || document.body.textContent;
  return text.substring(0, 1000).trim();
}

// Show Result Bubble
function showBubble(message, type = 'info') {
  if (jarvisBubble) {
    jarvisBubble.remove();
  }
  
  const bubble = document.createElement('div');
  bubble.id = 'jarvis-bubble';
  
  const colors = {
    info: '#667eea',
    success: '#48bb78',
    error: '#f56565'
  };
  
  bubble.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    max-width: 400px;
    background: white;
    border-left: 4px solid ${colors[type]};
    border-radius: 8px;
    padding: 16px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
    z-index: 999998;
    animation: slideIn 0.3s ease;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    color: #2d3748;
  `;
  
  bubble.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: start;">
      <div style="flex: 1; white-space: pre-wrap; word-wrap: break-word;">
        ${message}
      </div>
      <button id="jarvis-bubble-close" style="
        background: none;
        border: none;
        font-size: 20px;
        cursor: pointer;
        color: #a0aec0;
        margin-left: 10px;
      ">×</button>
    </div>
  `;
  
  document.body.appendChild(bubble);
  jarvisBubble = bubble;
  
  document.getElementById('jarvis-bubble-close').addEventListener('click', () => {
    bubble.remove();
    jarvisBubble = null;
  });
  
  // Auto-remove after 10 seconds
  setTimeout(() => {
    if (bubble.parentElement) {
      bubble.remove();
      jarvisBubble = null;
    }
  }, 10000);
}

// Text-to-Speech
function speak(text) {
  if ('speechSynthesis' in window) {
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;
    
    window.speechSynthesis.speak(utterance);
  }
}

// Listen for messages from popup or background
try {
  if (chrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'contextMenuAction') {
        processVoiceCommand(`${request.command} ${request.text}`);
      }
      sendResponse({ received: true });
      return true; // Keep the message channel open for async response
    });
  } else {
    console.warn('Chrome Extension API not available');
  }
} catch (error) {
  console.error('Error setting up message listener:', error);
}

// Add animation styles
const style = document.createElement('style');
style.textContent = `
  @keyframes slideIn {
    from {
      transform: translateX(100%);
      opacity: 0;
    }
    to {
      transform: translateX(0);
      opacity: 1;
    }
  }
`;
document.head.appendChild(style);

// Initialize
setTimeout(() => {
  createVoiceTrigger();
  console.log('Jarvis voice trigger ready!');
}, 1000);