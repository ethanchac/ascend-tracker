import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

console.log('Testing API keys...\n');

// Test Gemini
console.log('1. Testing Gemini API key...');
console.log('Key:', process.env.GEMINI_API_KEY?.substring(0, 20) + '...');

try {
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  // Try different models
  const models = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-pro'];

  let success = false;
  for (const modelName of models) {
    try {
      console.log(`  Trying model: ${modelName}...`);
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent('Say hello');
      const response = result.response;
      const text = response.text();

      console.log(`✅ Gemini API key works with model: ${modelName}!`);
      console.log('Response:', text.substring(0, 50) + '...\n');
      success = true;
      break;
    } catch (err) {
      console.log(`  ❌ ${modelName} failed:`, err.message.substring(0, 80));
    }
  }

  if (!success) {
    throw new Error('No working model found');
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

  const result = await model.generateContent('Say hello');
  const response = result.response;
  const text = response.text();

  console.log('✅ Gemini API key works!');
  console.log('Response:', text.substring(0, 50) + '...\n');
} catch (error) {
  console.log('❌ Gemini API key failed!');
  console.log('Error:', error.message, '\n');
}

// Test Henrik
console.log('2. Testing Henrik API key...');
console.log('Key:', process.env.HENRIK_API_KEY?.substring(0, 20) + '...');

try {
  const response = await fetch('https://api.henrikdev.xyz/valorant/v1/account/TenZ/tenz', {
    headers: {
      'Authorization': process.env.HENRIK_API_KEY
    }
  });

  const data = await response.json();

  if (response.ok) {
    console.log('✅ Henrik API key works!');
    console.log('Response:', JSON.stringify(data).substring(0, 100) + '...\n');
  } else {
    console.log('❌ Henrik API key failed!');
    console.log('Status:', response.status);
    console.log('Error:', JSON.stringify(data), '\n');
  }
} catch (error) {
  console.log('❌ Henrik API request failed!');
  console.log('Error:', error.message, '\n');
}
