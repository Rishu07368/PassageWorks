import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build:{
    chunkSizeWarningLimit:800,
    rollupOptions:{
      output:{
        manualChunks(id){
          if(id.includes("node_modules/three/"))return "three-core";
          if(id.includes("node_modules/@react-three/drei/"))return "three-drei";
          if(id.includes("node_modules/@react-three/fiber/"))return "three-fiber";
          if(id.includes("node_modules/jspdf/"))return "pdf-core";
          if(id.includes("node_modules/html2canvas/"))return "pdf-canvas";
        },
      },
    },
  },
})
