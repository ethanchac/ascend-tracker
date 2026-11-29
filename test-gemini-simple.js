import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
console.log('API Key:', apiKey);
console.log('Key length:', apiKey?.length);
console.log('\nTesting Gemini API...\n');

try {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

  const result = await model.generateContent('Hello');
  console.log('✅ Success!');
  console.log(result.response.text());
} catch (error) {
  console.log('❌ Failed!');
  console.log('Full error:', error);
}
