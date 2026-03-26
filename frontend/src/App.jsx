import React from 'react';
import Layout from './components/Layout';
import GraphVisualizer from './components/GraphVisualizer';
import ChatInterface from './components/ChatInterface';
import './App.css';

function App() {
  return (
    <Layout>
      <GraphVisualizer />
      <ChatInterface />
    </Layout>
  );
}

export default App;
