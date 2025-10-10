import { supabase } from '@/lib/supabase';

export async function GET() {
    try {
        // Test basic connection
        const { data, error } = await supabase
            .from('Messages')
            .select('count')
            .limit(1);

        if (error) {
            return new Response(
                JSON.stringify({ 
                    success: false, 
                    error: error.message,
                    details: error 
                }),
                { status: 500, headers: { 'Content-Type': 'application/json' } }
            );
        }

        return new Response(
            JSON.stringify({ 
                success: true, 
                message: 'Database connection successful',
                timestamp: new Date().toISOString()
            }),
            { headers: { 'Content-Type': 'application/json' } }
        );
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
