import { MessageService } from '@/lib/supabase';

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { message, isAI = false } = body;
        
        if (!message) {
            return new Response(
                JSON.stringify({ error: 'Message is required' }),
                { status: 400, headers: { 'Content-Type': 'application/json' } }
            );
        }

        const userId = parseInt(process.env.USER_ID || '123456');
        const result = await MessageService.saveMessage(userId, message, isAI);
        
        if (result) {
            return new Response(
                JSON.stringify({ 
                    success: true, 
                    message: 'Message saved successfully',
                    data: result
                }),
                { headers: { 'Content-Type': 'application/json' } }
            );
        } else {
            return new Response(
                JSON.stringify({ 
                    success: false, 
                    error: 'Failed to save message'
                }),
                { status: 500, headers: { 'Content-Type': 'application/json' } }
            );
        }
    } catch (error: any) {
        return new Response(
            JSON.stringify({ 
                success: false, 
                error: error.message || 'Unknown error' 
            }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
}
