export type ChatMessage = { 
  role: "user" | "assistant" | "system"; 
  content: string 
};

export type Location = {
  lat: number;
  lng: number;
};

export type LocationData = Location & {
  ts: number;
};
