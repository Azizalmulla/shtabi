import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_DB_URL!;
const supabaseAnonKey = process.env.SUPABASE_API_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Database types
export type Message = {
  id: number;
  created_at: string;
  user_id: number;
  message: string;
  isAI: boolean;
};

export type ChatMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};

// Database operations
export class MessageService {
  static async saveMessage(userId: number, message: string, isAI: boolean = false): Promise<Message | null> {
    try {
      console.log('[MessageService.saveMessage] Starting save:', { userId, messageLength: message.length, isAI });
      
      const { data, error } = await supabase
        .from('Messages')
        .insert([
          {
            user_id: userId,
            message: message,
            isAI: isAI
          }
        ])
        .select()
        .single();

      if (error) {
        console.error('[MessageService.saveMessage] Supabase error:', error);
        return null;
      }

      console.log('[MessageService.saveMessage] Success:', { id: data.id, created_at: data.created_at });
      return data;
    } catch (error) {
      console.error('[MessageService.saveMessage] Catch error:', error);
      return null;
    }
  }

  static async getChatHistory(userId: number, limit: number = 50): Promise<ChatMessage[]> {
    try {
      console.log('[MessageService.getChatHistory] Starting fetch:', { userId, limit });
      
      const { data, error } = await supabase
        .from('Messages')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .limit(limit);

      if (error) {
        console.error('[MessageService.getChatHistory] Supabase error:', error);
        return [];
      }

      console.log('[MessageService.getChatHistory] Fetched:', { count: data?.length || 0 });
      
      // Convert database messages to chat format
      return data.map(msg => ({
        role: msg.isAI ? 'assistant' as const : 'user' as const,
        content: msg.message
      }));
    } catch (error) {
      console.error('[MessageService.getChatHistory] Catch error:', error);
      return [];
    }
  }

  static async clearChatHistory(userId: number): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('Messages')
        .delete()
        .eq('user_id', userId);

      if (error) {
        console.error('Error clearing chat history:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Error clearing chat history:', error);
      return false;
    }
  }
}
