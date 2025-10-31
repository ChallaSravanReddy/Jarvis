// Floating Logo Component for Jarvis
class FloatingLogo {
  constructor() {
    this.isExpanded = false;
    this.isListening = false;
    this.initialize();
  }

  initialize() {
    this.createLogo();
    this.setupEventListeners();
    this.setupVoiceRecognition();
    this.checkGeminiAvailability();
  }

  createLogo() {
    // Create main container
    this.container = document.createElement('div');
    this.container.id = 'jarvis-floating-logo';
    this.container.title = 'Click to open Jarvis';
    
    // Create logo image
    this.logo = document.createElement('img');
    this.logo.src = chrome.runtime.getURL('assets/icon128.png');
    this.logo.alt = 'Jarvis';
    this.logo.className = 'jarvis-logo';
    
    // Create chat options (initially hidden)
    this.chatOptions = document.createElement('div');
    this.chatOptions.className = 'jarvis-chat-options';
    this.chatOptions.innerHTML = `
      <div class="option" data-command="summarize">Summarize</div>
      <div class="option" data-command="translate">Translate</div>
      <div class="option" data-command="ask">Ask Jarvis</div>
      <div class="option voice-command">
        <span class="mic-icon">🎤</span> Say "Hey Jarvis"
      </div>
    `;
    
    // Add elements to container
    this.container.appendChild(this.logo);
    this.container.appendChild(this.chatOptions);
    
    // Add to body
    document.body.appendChild(this.container);
    
    // Add styles
    this.addStyles();
  }

  addStyles() {
    const style = document.createElement('style');
    style.textContent = `
      #jarvis-floating-logo {
        position: fixed;
        bottom: 30px;
        right: 30px;
        z-index: 10000;
        cursor: pointer;
        transition: all 0.3s ease;
      }
      
      .jarvis-logo {
        width: 60px;
        height: 60px;
        border-radius: 50%;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        transition: all 0.3s ease;
      }
      
      .jarvis-logo:hover {
        transform: scale(1.1);
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.25);
      }
      
      .jarvis-chat-options {
        position: absolute;
        right: 70px;
        bottom: 0;
        background: white;
        border-radius: 12px;
        padding: 10px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        opacity: 0;
        visibility: hidden;
        transform: translateX(20px);
        transition: all 0.3s ease;
        width: 200px;
      }
      
      #jarvis-floating-logo:hover .jarvis-chat-options {
        opacity: 1;
        visibility: visible;
        transform: translateX(0);
      }
      
      .option {
        padding: 10px 15px;
        margin: 5px 0;
        border-radius: 8px;
        cursor: pointer;
        transition: background-color 0.2s;
      }
      
      .option:hover {
        background-color: #f1f3f4;
      }
      
      .voice-command {
        display: flex;
        align-items: center;
        color: #1a73e8;
        font-weight: 500;
      }
      
      .mic-icon {
        margin-right: 8px;
        font-size: 1.2em;
      }
      
      @media (max-width: 768px) {
        #jarvis-floating-logo {
          bottom: 20px;
          right: 20px;
        }
        
        .jarvis-logo {
          width: 50px;
          height: 50px;
        }
        
        .jarvis-chat-options {
          right: 60px;
          width: 180px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  setupEventListeners() {
    // Logo click - toggle inline popup iframe (so Jarvis appears on-page like a persistent logo)
    this.logo.addEventListener('click', (e) => {
      e.stopPropagation();
      // Toggle the inline popup iframe
      if (this.isExpanded) {
        this.destroyInlinePopup();
      } else {
        this.createInlinePopup();
      }
    });

    // Option clicks
    this.chatOptions.querySelectorAll('.option').forEach(option => {
      option.addEventListener('click', (e) => {
        e.stopPropagation();
        const command = option.dataset.command;
        if (command) {
          this.handleCommand(command);
        }
      });
    });

    // Listen for voice commands
    this.setupVoiceCommandListener();
  }

  setupVoiceRecognition() {
    this.recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = 'en-US';
    
    this.recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(result => result[0])
        .map(result => result.transcript.toLowerCase())
        .join('');
      
      if (transcript.includes('hey jarvis') || transcript.includes('hi jarvis')) {
        this.activateJarvis();
      }
    };
    
    this.recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
    };
  }

  setupVoiceCommandListener() {
    const voiceOption = this.chatOptions.querySelector('.voice-command');
    
    voiceOption.addEventListener('click', (e) => {
      e.stopPropagation();
      this.activateJarvis();
    });
  }

  activateJarvis() {
    // Show active state
    this.container.classList.add('active');

    // Open inline popup and start listening
    if (!this.isExpanded) this.createInlinePopup({ startListening: true });

    // Reset active state after animation
    setTimeout(() => {
      this.container.classList.remove('active');
    }, 1000);
  }

  async handleCommand(command) {
    let response;
    
    try {
      // Try Gemini Nano first
      if (window.chrome?.ai?.writer) {
        response = await this.processWithGemini(command);
      } 
      // Fallback to cloud API if Gemini not available
      if (!response) {
        response = await this.processWithCloudAPI(command);
      }
      
      this.showResponse(response);
    } catch (error) {
      console.error('Error processing command:', error);
      this.showResponse('Sorry, I encountered an error. Please try again.');
    }
  }

  async processWithGemini(command) {
    try {
      const result = await chrome.ai.writer.generate({
        prompt: command,
        maxTokens: 500,
        temperature: 0.7
      });
      return result.text;
    } catch (error) {
      console.warn('Gemini Nano not available, falling back to cloud API');
      return null;
    }
  }

  async processWithCloudAPI(command) {
    // This would be replaced with actual API calls to your preferred cloud AI service
    // For example: OpenAI, Anthropic, etc.
    return `I would process "${command}" using a cloud AI service.`;
  }

  showResponse(message) {
    // This could be enhanced to show a more sophisticated response UI
    const response = document.createElement('div');
    response.className = 'jarvis-response';
    response.textContent = message;
    
    // Position near the logo
    const rect = this.logo.getBoundingClientRect();
    response.style.position = 'fixed';
    response.style.right = '100px';
    response.style.bottom = '30px';
    response.style.maxWidth = '300px';
    response.style.padding = '15px';
    response.style.background = 'white';
    response.style.borderRadius = '12px';
    response.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.15)';
    response.style.zIndex = '10001';
    
    document.body.appendChild(response);
    
    // Auto-remove after some time
    setTimeout(() => {
      response.remove();
    }, 10000);
  }

  // Create an inline iframe popup that loads the extension popup UI
  createInlinePopup(options = {}) {
    if (this.isExpanded) return;
    this.isExpanded = true;

    // Container for iframe
    this.inlineContainer = document.createElement('div');
    this.inlineContainer.className = 'jarvis-inline-container';
    this.inlineContainer.style.position = 'fixed';
    this.inlineContainer.style.right = '30px';
    this.inlineContainer.style.bottom = '110px';
    this.inlineContainer.style.zIndex = '10002';
    this.inlineContainer.style.width = '360px';
    this.inlineContainer.style.height = '560px';
    this.inlineContainer.style.boxShadow = '0 8px 24px rgba(0,0,0,0.2)';
    this.inlineContainer.style.borderRadius = '12px';
    this.inlineContainer.style.overflow = 'hidden';
    this.inlineContainer.style.background = 'white';

    // Header with close button
    const header = document.createElement('div');
    header.style.height = '42px';
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    header.style.padding = '0 8px';
    header.style.background = '#ffffff';

    const title = document.createElement('div');
    title.textContent = 'Jarvis';
    title.style.fontWeight = '600';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.border = 'none';
    closeBtn.style.background = 'transparent';
    closeBtn.style.fontSize = '18px';
    closeBtn.style.cursor = 'pointer';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.destroyInlinePopup();
    });

    header.appendChild(title);
    header.appendChild(closeBtn);

    // Iframe
    const iframe = document.createElement('iframe');
    iframe.src = chrome.runtime.getURL('popup/popup.html');
    iframe.style.width = '100%';
    iframe.style.height = 'calc(100% - 42px)';
    iframe.style.border = '0';
    iframe.style.display = 'block';

    this.inlineContainer.appendChild(header);
    this.inlineContainer.appendChild(iframe);
    document.body.appendChild(this.inlineContainer);

    // Optional: post message to iframe to start listening
    if (options.startListening) {
      iframe.addEventListener('load', () => {
        iframe.contentWindow.postMessage({ action: 'startListening' }, '*');
      });
    }
  }

  destroyInlinePopup() {
    if (!this.isExpanded) return;
    this.isExpanded = false;
    if (this.inlineContainer) {
      this.inlineContainer.remove();
      this.inlineContainer = null;
    }
  }

  checkGeminiAvailability() {
    if (!window.chrome?.ai?.writer) {
      console.log('Gemini Nano is not available in this browser');
      // You could show a message to the user or enable cloud API fallback
    }
  }

  checkGeminiAvailability() {
    if (!window.chrome?.ai?.writer) {
      console.log('Gemini Nano is not available in this browser');
      // You could show a message to the user or enable cloud API fallback
    }
  }
}

// Initialize the floating logo when the page loads
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new FloatingLogo());
} else {
  new FloatingLogo();
}
