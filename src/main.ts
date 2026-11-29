/**
 * Application entry point
 */

import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { registerBuiltinCommands } from './commands'
import { installHistoryCache } from './history/persistence'
import { initializePlugins } from './plugins'
import './style.css'
import App from './App.vue'
import { errorHandler } from './utils/errorHandler'

async function bootstrap() {
  const pinia = createPinia()
  const app = createApp(App)

  app.use(pinia)

  await initializePlugins()
  registerBuiltinCommands()

  try {
    await installHistoryCache()
  } catch (error) {
    errorHandler.handleRuntimeError(
      'History cache is unavailable; continuing without persistence',
      error instanceof Error ? error : undefined,
      { operation: 'installHistoryCache' }
    )
  }

  app.mount('#app')
}

bootstrap().catch((error) => {
  errorHandler.handleRuntimeError(
    'Application bootstrap failed',
    error instanceof Error ? error : undefined,
    { operation: 'bootstrap' }
  )
})
