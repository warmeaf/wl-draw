import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { registerBuiltinCommands } from './commands'
import { bootstrap } from './composables/useBootstrap'
import './style.css'
import App from './App.vue'

const app = createApp(App)
app.use(createPinia())

// 命令在首次渲染之前注册，工具栏不会观察到「尚未注册」的中间状态。
registerBuiltinCommands()

// 先挂载，让加载、错误与重试状态始终有可见界面；失败不再是白屏。
app.mount('#app')
void bootstrap()
