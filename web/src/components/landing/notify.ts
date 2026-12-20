import { createContext } from 'react';

export const Notify = createContext<(message: string) => void>(() => {});
