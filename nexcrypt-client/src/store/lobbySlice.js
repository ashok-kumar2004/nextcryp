import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  createRoom: {
    maxCapacity: 10,
    expiryTime: 60,
    inviteEmail: '',
  },
  joinRoom: {
    roomIdOrLink: '',
  }
};

const lobbySlice = createSlice({
  name: 'lobby',
  initialState,
  reducers: {
    setCreateRoomField: (state, action) => {
      const { field, value } = action.payload;
      state.createRoom[field] = value;
    },
    setJoinRoomField: (state, action) => {
      const { field, value } = action.payload;
      state.joinRoom[field] = value;
    },
    resetLobby: () => initialState,
  },
});

export const { setCreateRoomField, setJoinRoomField, resetLobby } = lobbySlice.actions;
export default lobbySlice.reducer;
