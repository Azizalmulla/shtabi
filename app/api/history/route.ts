import { MessageService } from '../../../lib/supabase';
import { NextRequest } from 'next/server';

// Get constant user ID from environment
const CONSTANT_USER_ID = parseInt(process.env.USER_ID || '123456');

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const limit = parseInt(searchParams.get('limit') || '50');
        
        const chatHistory = await MessageService.getChatHistory(CONSTANT_USER_ID, limit);
        
        return new Response(
            JSON.stringify({ messages: chatHistory }),
            { headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('Error fetching chat history:', error);
        return new Response(
            JSON.stringify({ error: 'Failed to fetch chat history' }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const success = await MessageService.clearChatHistory(CONSTANT_USER_ID);
        
        if (success) {
            return new Response(
                JSON.stringify({ message: 'Chat history cleared successfully' }),
                { headers: { 'Content-Type': 'application/json' } }
            );
        } else {
            return new Response(
                JSON.stringify({ error: 'Failed to clear chat history' }),
                { status: 500, headers: { 'Content-Type': 'application/json' } }
            );
        }
    } catch (error: any) {
        console.error('Error clearing chat history:', error);
        return new Response(
            JSON.stringify({ error: 'Failed to clear chat history' }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
}
