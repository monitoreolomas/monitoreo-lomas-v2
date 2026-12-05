import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@monitoreo/compartido/estilos.css'
import '../../reportes/src/reportes.css'

import { App } from './App.jsx'

createRoot(document.getElementById('raiz')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
