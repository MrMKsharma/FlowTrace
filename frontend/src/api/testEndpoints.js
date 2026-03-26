/**
 * API Endpoint Testing Script
 * Run this to verify all backend endpoints are accessible
 */

import { apiClient } from './config.js';

export async function testAllEndpoints() {
  const results = {
    passed: [],
    failed: [],
  };

  console.log('🧪 Testing API Endpoints...\n');

  // Test 1: Health check
  try {
    const response = await apiClient.get('/health');
    console.log('✅ GET /health:', response.status, response.data);
    results.passed.push('/health');
  } catch (error) {
    console.error('❌ GET /health failed:', error.message);
    results.failed.push('/health');
  }

  // Test 2: Get graph data
  try {
    const response = await apiClient.get('/api/graph');
    console.log('✅ GET /api/graph:', response.status, `(${response.data.nodes.length} nodes, ${response.data.edges.length} edges)`);
    results.passed.push('/api/graph');
  } catch (error) {
    console.error('❌ GET /api/graph failed:', error.message);
    results.failed.push('/api/graph');
  }

  // Test 3: Get graph with filter
  try {
    const response = await apiClient.get('/api/graph?entity_type=Order');
    console.log('✅ GET /api/graph?entity_type=Order:', response.status, `(${response.data.nodes.length} nodes)`);
    results.passed.push('/api/graph?entity_type=Order');
  } catch (error) {
    console.error('❌ GET /api/graph?entity_type=Order failed:', error.message);
    results.failed.push('/api/graph?entity_type=Order');
  }

  // Test 4: Get neighbors (using first node from graph)
  try {
    const graphResponse = await apiClient.get('/api/graph');
    if (graphResponse.data.nodes.length > 0) {
      const firstNodeId = graphResponse.data.nodes[0].id;
      const response = await apiClient.get(`/api/graph/neighbors/${firstNodeId}`);
      console.log('✅ GET /api/graph/neighbors/:id:', response.status, `(${response.data.neighbors.length} neighbors)`);
      results.passed.push('/api/graph/neighbors/:id');
    }
  } catch (error) {
    console.error('❌ GET /api/graph/neighbors/:id failed:', error.message);
    results.failed.push('/api/graph/neighbors/:id');
  }

  // Test 5: Chat endpoint with valid query
  try {
    const response = await apiClient.post('/api/chat', {
      query: 'How many orders are in the database?',
      history: []
    });
    console.log('✅ POST /api/chat (valid query):', response.status);
    console.log('   Answer:', response.data.answer.substring(0, 100) + '...');
    results.passed.push('/api/chat (valid)');
  } catch (error) {
    console.error('❌ POST /api/chat (valid query) failed:', error.message);
    results.failed.push('/api/chat (valid)');
  }

  // Test 6: Chat endpoint with off-topic query
  try {
    const response = await apiClient.post('/api/chat', {
      query: 'What is the weather today?',
      history: []
    });
    console.log('✅ POST /api/chat (off-topic query):', response.status);
    console.log('   Rejected:', response.data.rejected);
    console.log('   Answer:', response.data.answer);
    results.passed.push('/api/chat (off-topic)');
  } catch (error) {
    console.error('❌ POST /api/chat (off-topic query) failed:', error.message);
    results.failed.push('/api/chat (off-topic)');
  }

  // Summary
  console.log('\n📊 Test Summary:');
  console.log(`✅ Passed: ${results.passed.length}/${results.passed.length + results.failed.length}`);
  console.log(`❌ Failed: ${results.failed.length}/${results.passed.length + results.failed.length}`);

  if (results.failed.length > 0) {
    console.log('\nFailed endpoints:', results.failed.join(', '));
  }

  return results;
}

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  testAllEndpoints();
}
