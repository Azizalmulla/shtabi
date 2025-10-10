import { z } from 'zod';
import { tool } from '@langchain/core/tools';

export const tavilySearchTool = tool(
    async (input: any) => {
        const { query, max_results, include_domains, exclude_domains, search_depth, include_answer, include_raw_content, include_images } = input || {};
        
        if (!process.env.TAVILY_API_KEY) {
            return 'Tavily search is not available - API key not configured.';
        }

        try {
            const response = await fetch('https://api.tavily.com/search', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    api_key: process.env.TAVILY_API_KEY,
                    query: query || '',
                    max_results: max_results || 5,
                    include_domains: include_domains || undefined,
                    exclude_domains: exclude_domains || undefined,
                    search_depth: search_depth || 'basic',
                    include_answer: include_answer || false,
                    include_raw_content: include_raw_content || false,
                    include_images: include_images || false,
                }),
            });

            if (!response.ok) {
                throw new Error(`Tavily API error: ${response.status}`);
            }

            const data = await response.json();
            
            if (!data.results || data.results.length === 0) {
                return 'No search results found.';
            }

            // Format results for better readability
            const formattedResults = data.results.map((result: any, index: number) => {
                return `${index + 1}. ${result.title}

${result.url}

${result.content}

${result.score ? `Relevance: ${(result.score * 100).toFixed(0)}%` : ''}`;
            }).join('\n\n');

            return `Search Results for "${query}":\n\n${formattedResults}`;
        } catch (error) {
            console.error('[tavily.error]', error);
            return `Search failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
        }
    },
    {
        name: 'tavily_search',
        description: 'Search the web for current information, news, and general knowledge. Use this when users ask about recent events, general information, or topics not related to places.',
        schema: z.object({
            query: z.string().describe('The search query to look up on the web'),
            max_results: z.number().optional().describe('Maximum number of results to return (default: 5)'),
            include_domains: z.array(z.string()).optional().describe('List of domains to include in search (e.g., ["wikipedia.org", "news.com"])'),
            exclude_domains: z.array(z.string()).optional().describe('List of domains to exclude from search'),
            search_depth: z.enum(['basic', 'advanced']).optional().describe('Search depth - basic for faster results, advanced for more comprehensive'),
            include_answer: z.boolean().optional().describe('Whether to include a direct answer in results'),
            include_raw_content: z.boolean().optional().describe('Whether to include raw content from pages'),
            include_images: z.boolean().optional().describe('Whether to include images in results'),
        }),
    }
);
