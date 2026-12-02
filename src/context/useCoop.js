import { createContext, useContext } from 'react'

export const CoopContext = createContext(null)

export function useCoop() {
  const context = useContext(CoopContext)

  if (!context) {
    throw new Error('useCoop deve ser usado dentro de CoopProvider.')
  }

  return context
}
