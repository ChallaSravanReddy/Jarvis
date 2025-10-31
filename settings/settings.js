import { config, initConfig } from '../utils/config.js';

// Initialize the configuration
async function init() {
    // Wait for the DOM to be fully loaded
    document.addEventListener('DOMContentLoaded', async () => {
        // Initialize the config
        await initConfig();
        
        // Load saved settings
        loadSettings();
        
        // Set up event listeners
        setupEventListeners();
    });
}

// Load saved settings into the form
function loadSettings() {
    // Get form elements
    const openaiKeyInput = document.getElementById('openai-key');
    const googleAIKeyInput = document.getElementById('google-ai-key');
    const geminiKeyInput = document.getElementById('gemini-key');
    const apiBaseUrlInput = document.getElementById('api-base-url');
    
    // Set the values from config
    openaiKeyInput.value = config.get('OPENAI_API_KEY') || '';
    googleAIKeyInput.value = config.get('GOOGLE_AI_API_KEY') || '';
    if (geminiKeyInput) geminiKeyInput.value = config.get('geminiApiKey') || '';
    apiBaseUrlInput.value = config.get('API_BASE_URL') || 'https://api.openai.com/v1';
    
    // Set up toggle visibility for password fields
    setupToggleVisibility();
}

// Set up event listeners
function setupEventListeners() {
    // Save button
    const saveBtn = document.getElementById('save-btn');
    saveBtn.addEventListener('click', saveSettings);
    
    // Save on Enter key in input fields
    const inputs = document.querySelectorAll('input');
    inputs.forEach(input => {
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                saveSettings();
            }
        });
    });
}

// Set up toggle visibility for password fields
function setupToggleVisibility() {
    const toggleButtons = document.querySelectorAll('.toggle-visibility');
    
    toggleButtons.forEach(button => {
        button.addEventListener('click', () => {
            const targetId = button.getAttribute('data-target');
            const input = document.getElementById(targetId);
            
            if (input.type === 'password') {
                input.type = 'text';
                button.textContent = '👁️';
            } else {
                input.type = 'password';
                button.textContent = '👁️';
            }
        });
    });
}

// Save settings to chrome.storage
async function saveSettings() {
    // Get form elements
    const openaiKey = document.getElementById('openai-key').value.trim();
    const googleAIKey = document.getElementById('google-ai-key').value.trim();
    const geminiKey = (document.getElementById('gemini-key') || {}).value?.trim() || '';
    const apiBaseUrl = document.getElementById('api-base-url').value.trim();
    
    // Update config
    await config.set('OPENAI_API_KEY', openaiKey);
    await config.set('GOOGLE_AI_API_KEY', googleAIKey);
    if (geminiKey) await config.set('geminiApiKey', geminiKey);
    await config.set('API_BASE_URL', apiBaseUrl || 'https://api.openai.com/v1');
    
    // Show success message
    showStatus('Settings saved successfully!', 'success');
    
    // Hide the status message after 3 seconds
    setTimeout(() => {
        hideStatus();
    }, 3000);
}

// Show status message
function showStatus(message, type = 'success') {
    const statusElement = document.getElementById('status');
    statusElement.textContent = message;
    statusElement.className = `status-message visible ${type}`;
}

// Hide status message
function hideStatus() {
    const statusElement = document.getElementById('status');
    statusElement.className = 'status-message';
}

// Initialize the settings page
init();
