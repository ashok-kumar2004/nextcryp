import { configureStore } from '@reduxjs/toolkit';
import lobbyReducer from './lobbySlice';

export const store = configureStore({
  reducer: {
    lobby: lobbyReducer,
  },
});
