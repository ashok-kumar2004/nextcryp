import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  createRoom: {
    roomName: '',
    maxCapacity: 10,
    expiryTime: 60,
    inviteEmail: '',
    isOneTime: false,
    password: '',
  },
  joinRoom: {
    roomIdOrLink: '',
    password: '',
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
