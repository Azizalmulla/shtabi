# shtabi

## Overview

**shtabi** is a web application that provides a conversational interface for discovering places and information, with support for location-based queries. It features a chat UI, location prompts, and integrates with browser geolocation to enhance user experience.

## Features

- Conversational chat interface with assistant and user bubbles
- Location-based suggestions using browser geolocation
- Persistent chat history (loaded from `/api/history`)
- Markdown rendering for assistant responses
- Responsive and modern UI

## Project Structure

- `app/ask/page.tsx`: Main chat page, handles chat logic, location, and UI
- `app/components/`: Reusable UI components (location prompt, markdown renderer, etc.)
- `app/globals.css`: Global styles for the app
- `app/page.tsx`: Landing page with location prompt
- `tsconfig.json`: TypeScript configuration

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or newer recommended)
- [npm](https://www.npmjs.com/) or [yarn](https://yarnpkg.com/)

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Azizalmulla/shtabi.git
   cd shtabi
   ```

2. **Install dependencies:**
   ```bash
   npm i --legacy-peer-deps
   # or
   yarn install
   ```

3. **Configure API Keys:**
   
   This application requires a Tavily API key for search functionality. Follow these steps to set it up:
   
   - Visit [Tavily](https://tavily.com/) and sign up for an account
   - Get your API key from the dashboard
   - Create a `.env.local` file in the root directory
   - Add your API key:
     ```bash
     TAVILY_API_KEY=your_tavily_api_key_here
     ```

### Running the App

Start the development server:

   ```bash
   npm run dev
   ```
