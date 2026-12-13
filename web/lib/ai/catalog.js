// Who you can connect, for the AI page and the demo (no server code here).
export const PROVIDER_INFO = {
  gemini: {
    name: 'Google Gemini',
    free: 'Free tier with daily limits',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'Starts with AIza',
  },
  groq: {
    name: 'Groq',
    free: 'Free tier, rate limited per minute',
    keyUrl: 'https://console.groq.com/keys',
    keyHint: 'Starts with gsk_',
  },
  openrouter: {
    name: 'OpenRouter',
    free: 'Models ending in :free cost nothing',
    keyUrl: 'https://openrouter.ai/keys',
    keyHint: 'Starts with sk-or-',
  },
  mistral: {
    name: 'Mistral',
    free: 'Free "Experiment" plan',
    keyUrl: 'https://console.mistral.ai/api-keys',
    keyHint: '32 characters',
  },
  anthropic: {
    name: 'Anthropic Claude',
    free: 'Paid, no free tier',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyHint: 'Starts with sk-ant-',
  },
};
