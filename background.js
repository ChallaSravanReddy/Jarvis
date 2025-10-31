// Background Service Worker
console.log('Jarvis Background Service Worker Started');

// Initialize configuration
let geminiApiKey = null;
let geminiModel = null;
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';

// Rate limiting configuration
const rateLimiter = {
  requests: [],
  maxRequests: 30, // Reduced to 30 requests per minute to be more conservative
  interval: 60 * 1000, // 1 minute in milliseconds
  minDelay: 2000, // Minimum 2 second delay between requests
  
  async checkLimit() {
    const now = Date.now();
    // Remove requests older than our interval
    this.requests = this.requests.filter(time => now - time < this.interval);
    
    // Check if we've hit the rate limit
    if (this.requests.length >= this.maxRequests) {
      const oldestRequest = this.requests[0];
      const timeToWait = Math.max(
        this.interval - (now - oldestRequest),
        this.minDelay
      );
      console.log(`Rate limit reached, waiting ${timeToWait}ms`);
      await new Promise(resolve => setTimeout(resolve, timeToWait));
      // Recursive check after waiting to ensure we're under limit
      return this.checkLimit();
    }
    
    // Enforce minimum delay between requests
    if (this.requests.length > 0) {
      const lastRequest = this.requests[this.requests.length - 1];
      const timeSinceLastRequest = now - lastRequest;
      if (timeSinceLastRequest < this.minDelay) {
        const delayNeeded = this.minDelay - timeSinceLastRequest;
        console.log(`Enforcing minimum delay, waiting ${delayNeeded}ms`);
        await new Promise(resolve => setTimeout(resolve, delayNeeded));
      }
    }
    
    this.requests.push(now);
    return true;
  },

  getStatus() {
    const now = Date.now();
    this.requests = this.requests.filter(time => now - time < this.interval);
    return {
      requestsRemaining: this.maxRequests - this.requests.length,
      resetInMs: this.requests.length > 0 ? this.interval - (now - this.requests[0]) : 0,
      isLimited: this.requests.length >= this.maxRequests
    };
  }
};

// Initialize Gemini configuration
async function initializeGemini() {
  try {
    const models = await listModels();
    const preferredModel = models.find(m => 
      m.name === 'models/gemini-pro' || 
      m.name.includes('gemini-pro')
    );
    
    if (!preferredModel) {
      throw new Error('Gemini Pro model not found in available models');
    }

    geminiModel = preferredModel.name;
    console.log('Selected Gemini model:', geminiModel);
    return true;
  } catch (error) {
    console.error('Failed to initialize Gemini:', error);
    return false;
  }
}

// List available models
async function listModels() {
  try {
    const apiKey = await getApiKey();
    if (!apiKey) {
      throw new Error('API key not configured');
    }

    const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
    url.searchParams.append('key', apiKey);

    const response = await fetch(url.toString());
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    console.log('Available models:', data);
    return data.models || [];
  } catch (error) {
    console.error('Error listing models:', error);
    throw error;
  }
}

// Load API key from storage
async function loadApiKey() {
  try {
    const result = await chrome.storage.sync.get(['geminiApiKey']);
    geminiApiKey = result.geminiApiKey;
    console.log('API key loaded:', geminiApiKey ? 'Present' : 'Missing');
    return !!geminiApiKey;
  } catch (error) {
    console.error('Error loading API key:', error);
    return false;
  }
}

// Listen for API key changes
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync' && changes.geminiApiKey) {
    geminiApiKey = changes.geminiApiKey.newValue;
    console.log('API key updated:', geminiApiKey ? 'Present' : 'Missing');
  }
});

// Initialize on startup
async function initialize() {
  await loadApiKey();
  await initializeGemini();
}

initialize();

// Check and initialize AI capabilities
async function initializeAI() {
  try {
    // Initialize Gemini API
    const hasApiKey = await loadApiKey();
    if (!hasApiKey) {
      console.error('Gemini API key not configured');
      return false;
    }

    const isGeminiAvailable = await initializeGemini();
    if (!isGeminiAvailable) {
      console.error('Gemini API not available');
      return false;
    }

    // Log Gemini API availability
    console.log('Gemini API Available:', isGeminiAvailable);
    return isGeminiAvailable;
  } catch (error) {
    console.error('AI initialization error:', error);
    return false;
  }
}

// Initialize AI when extension loads
initializeAI().then(available => {
  chrome.storage.local.set({ 'aiAvailable': available });
  console.log('AI initialization complete, available:', available);
});

// Context Menu Setup
chrome.runtime.onInstalled.addListener(() => {
  const menuItems = [
    { id: 'summarize', title: 'Summarize with Jarvis' },
    { id: 'translate', title: 'Translate with Jarvis' },
    { id: 'grammar', title: 'Fix Grammar' },
    { id: 'rephrase', title: 'Rephrase' },
    { id: 'chat', title: 'Ask Jarvis' }
  ];

  menuItems.forEach(item => {
    chrome.contextMenus.create({
      id: item.id,
      title: item.title,
      contexts: ['selection']
    });
  });
});

// Context Menu Click Handler
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.selectionText) {
    chrome.tabs.sendMessage(tab.id, {
      action: 'contextMenuAction',
      command: info.menuItemId,
      text: info.selectionText
    });
  }
});

// Message Handler
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Received message:', request);
  
  if (request.action === 'processAI') {
    // Handle AI requests
    handleAIRequest(request)
      .then(result => {
        console.log('AI request succeeded:', result);
        sendResponse({ 
          success: true, 
          result: typeof result === 'string' ? result : result.text || JSON.stringify(result)
        });
      })
      .catch(error => {
        console.error('AI request failed:', error);
        sendResponse({ 
          success: false, 
          error: error.message || 'An unexpected error occurred'
        });
      });
    return true; // Keep channel open for async response
  } else if (request.action === 'clearChat') {
    // Clear chat history from storage
    chrome.storage.local.remove(['chatHistory'], () => {
      console.log('Chat history cleared');
      sendResponse({ success: true });
    });
    return true; // Keep channel open for async response
  }
});

// AI Request Handler
async function handleAIRequest(request) {
  const { command, text, options } = request;
  
  try {
    switch (command) {
      case 'summarize':
        return await summarizeText(text);
      case 'translate':
        return await translateText(text, options?.targetLang || 'es');
      case 'grammar':
        return await proofreadText(text);
      case 'rephrase':
      case 'rewrite':
        return await rewriteText(text, options?.tone || 'professional');
      case 'write':
        return await writeText(text);
      case 'chat':
        return await chatWithAI(text);
      default:
        throw new Error('Unknown command: ' + command);
    }
  } catch (error) {
    console.error('AI Request Error:', error);
    throw error;
  }
}

// AI Functions with Gemini Nano API
async function summarizeText(text) {
  try {
    if (chrome.ai && chrome.ai.summarizer) {
      const canSummarize = await chrome.ai.summarizer.capabilities();
      if (canSummarize.available === 'no') {
        return fallbackSummarize(text);
      }
      
      const summarizer = await chrome.ai.summarizer.create();
      const result = await summarizer.summarize(text);
      return result;
    }
    return fallbackSummarize(text);
  } catch (error) {
    console.error('Summarize error:', error);
    return fallbackSummarize(text);
  }
}

async function translateText(text, targetLang) {
  try {
    if (chrome.ai && chrome.ai.translator) {
      const canTranslate = await chrome.ai.translator.capabilities();
      if (canTranslate.available === 'no') {
        return fallbackTranslate(text, targetLang);
      }
      
      const translator = await chrome.ai.translator.create({
        sourceLanguage: 'en',
        targetLanguage: targetLang
      });
      const result = await translator.translate(text);
      return result;
    }
    return fallbackTranslate(text, targetLang);
  } catch (error) {
    console.error('Translate error:', error);
    return fallbackTranslate(text, targetLang);
  }
}

async function proofreadText(text) {
  try {
    if (chrome.ai && chrome.ai.rewriter) {
      const canProofread = await chrome.ai.rewriter.capabilities();
      if (canProofread.available === 'no') {
        return fallbackProofread(text);
      }
      
      const proofreader = await chrome.ai.rewriter.create({
        tone: 'formal',
        length: 'as-is'
      });
      const result = await proofreader.rewrite(text);
      return result;
    }
    return fallbackProofread(text);
  } catch (error) {
    console.error('Proofread error:', error);
    return fallbackProofread(text);
  }
}

async function rewriteText(text, tone = 'professional') {
  try {
    if (chrome.ai && chrome.ai.rewriter) {
      const canRewrite = await chrome.ai.rewriter.capabilities();
      if (canRewrite.available === 'no') {
        return fallbackRewrite(text, tone);
      }
      
      const rewriter = await chrome.ai.rewriter.create({
        tone: tone,
        length: 'as-is'
      });
      const result = await rewriter.rewrite(text);
      return result;
    }
    return fallbackRewrite(text, tone);
  } catch (error) {
    console.error('Rewrite error:', error);
    return fallbackRewrite(text, tone);
  }
}

async function writeText(prompt) {
  try {
    if (chrome.ai && chrome.ai.writer) {
      const canWrite = await chrome.ai.writer.capabilities();
      if (canWrite.available === 'no') {
        return fallbackWrite(prompt);
      }
      
      const writer = await chrome.ai.writer.create();
      const result = await writer.write(prompt);
      return result;
    }
    return fallbackWrite(prompt);
  } catch (error) {
    console.error('Write error:', error);
    return fallbackWrite(prompt);
  }
}

async function chatWithAI(message) {
  try {
    if (chrome.ai && chrome.ai.languageModel) {
      const canChat = await chrome.ai.languageModel.capabilities();
      if (canChat.available === 'no') {
        return fallbackChat(message);
      }
      
      const session = await chrome.ai.languageModel.create();
      const result = await session.prompt(message);
      return result;
    }
    return fallbackChat(message);
  } catch (error) {
    console.error('Chat error:', error);
    return fallbackChat(message);
  }
}

// Fallback Functions using Gemini API

async function getApiKey() {
  if (!geminiApiKey) {
    // Try to load the key if not already loaded
    await loadApiKey();
  }
  if (!geminiApiKey) {
    throw new Error('Please configure your Gemini API key in the extension settings (click the extension icon and then the gear/settings icon)');
  }
  return geminiApiKey;
}

async function callGeminiApi(body, retryCount = 0) {
  const maxRetries = 3;
  const baseDelay = 1000; // 1 second

  try {
    const apiKey = await getApiKey();
    if (!apiKey) {
      throw new Error('Gemini API key not configured');
    }

    // Initialize Gemini if not already initialized
    if (!geminiModel) {
      await initializeGemini();
    }

    if (!geminiModel) {
      throw new Error('Failed to initialize Gemini model');
    }

    // Check rate limit before making request
    await rateLimiter.checkLimit();

    // Construct the proper Gemini API URL using the discovered model name
    const url = new URL(`${GEMINI_BASE_URL}/v1beta/${geminiModel}:generateContent`);
    url.searchParams.append('key', apiKey);

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errorText = await response.text();
      const errorData = JSON.parse(errorText);

      // Handle rate limiting
      if (response.status === 429) {
        if (retryCount < maxRetries) {
          const delay = Math.pow(2, retryCount) * baseDelay;
          console.log(`Rate limited. Retrying in ${delay}ms... (Attempt ${retryCount + 1}/${maxRetries})`);
          await new Promise(resolve => setTimeout(resolve, delay));
          return callGeminiApi(body, retryCount + 1);
        }
        throw new Error('Rate limit exceeded. Please try again in a few minutes.');
      }

      throw new Error(`Gemini API error: ${response.status} - ${JSON.stringify(errorData, null, 2)}`);
    }

    return response.json();
  } catch (error) {
    if (error.message.includes('Rate limit') && retryCount < maxRetries) {
      const delay = Math.pow(2, retryCount) * baseDelay;
      console.log(`Error occurred. Retrying in ${delay}ms... (Attempt ${retryCount + 1}/${maxRetries})`);
      await new Promise(resolve => setTimeout(resolve, delay));
      return callGeminiApi(body, retryCount + 1);
    }
    throw error;
  }

  const response = await fetch(url.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Gemini API error:', {
      status: response.status,
      statusText: response.statusText,
      error: errorText
    });
    
    if (response.status === 401) {
      throw new Error('Invalid API key. Please check your Gemini API key in settings.');
    }
    throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
  }

  return response.json();
}

async function fallbackSummarize(text) {
  const result = await callGeminiApi({
    contents: [{
      role: "user",
      parts: [{
        text: `Please summarize this text concisely:\n\n${text}`
      }]
    }]
  });
  return result.candidates[0].content.parts[0].text;
}

async function fallbackTranslate(text, targetLang) {
  const result = await callGeminiApi({
    contents: [{
      role: "user",
      parts: [{
        text: `Translate this text to ${targetLang}:\n\n${text}`
      }]
    }]
  });
  return result.candidates[0].content.parts[0].text;
}

async function fallbackProofread(text) {
  const result = await callGeminiApi({
    contents: [{
      role: "user",
      parts: [{
        text: `Proofread and correct this text:\n\n${text}`
      }]
    }]
  });
  return result.candidates[0].content.parts[0].text;
}

async function fallbackRewrite(text, tone) {
  const result = await callGeminiApi({
    contents: [{
      role: "user",
      parts: [{
        text: `Rewrite this text in a ${tone} tone:\n\n${text}`
      }]
    }]
  });
  return result.candidates[0].content.parts[0].text;
}

async function fallbackWrite(prompt) {
  const result = await callGeminiApi({
    contents: [{
      role: "user",
      parts: [{
        text: prompt
      }]
    }]
  });
  return result.candidates[0].content.parts[0].text;
}

async function fallbackChat(message) {
  const result = await callGeminiApi({
    contents: [{
      role: "user",
      parts: [{
        text: `You are Jarvis, a helpful AI assistant. Respond to: ${message}`
      }]
    }]
  });
  return result.candidates[0].content.parts[0].text;
}