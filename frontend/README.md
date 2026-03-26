# ERP Graph Query System - Frontend

React + Vite frontend for the ERP Graph Query System.

## Tech Stack

- **React 19** - UI framework
- **Vite** - Build tool and dev server
- **react-force-graph-2d** - Graph visualization library
- **axios** - HTTP client for API communication

## Project Structure

```
frontend/
├── src/
│   ├── components/
│   │   ├── Layout.jsx          # Two-panel layout container
│   │   ├── Layout.css          # Layout styling
│   │   ├── GraphVisualizer.jsx # Graph visualization component (placeholder)
│   │   └── ChatInterface.jsx   # Chat interface component (placeholder)
│   ├── App.jsx                 # Main application component
│   ├── App.css                 # Application styles
│   ├── index.css               # Global styles
│   └── main.jsx                # Application entry point
├── public/                     # Static assets
└── package.json                # Dependencies and scripts
```

## Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## Features

- Two-panel responsive layout (graph on left, chat on right)
- Mobile-responsive design that stacks panels vertically on small screens
- Dark theme optimized for data visualization
- Ready for graph visualization and chat interface implementation

## Next Steps

- Implement GraphVisualizer component with react-force-graph-2d
- Implement ChatInterface component with message history
- Connect to backend API endpoints
