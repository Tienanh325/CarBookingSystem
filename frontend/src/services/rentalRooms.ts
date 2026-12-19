interface RoomSocket {
  readonly connected: boolean;
  on(event: "connect", listener: () => void): void;
  off(event: "connect", listener: () => void): void;
  emit(event: "join:rental" | "leave:rental", id: string): void;
}
type Room = { count: number; join: () => void };
const subscriptions = new WeakMap<RoomSocket, Map<string, Room>>();

// Detail, messages and documents can all be mounted for the same booking.
export function watchRentalRoom(socket: RoomSocket, id: string) {
  const rooms = subscriptions.get(socket) ?? new Map<string, Room>();
  subscriptions.set(socket, rooms);
  let room = rooms.get(id);
  if (!room) {
    const join = () => socket.emit("join:rental", id);
    room = { count: 0, join };
    rooms.set(id, room);
    socket.on("connect", join);
    // Do not buffer room changes while offline. Only current rooms should rejoin.
    if (socket.connected) join();
  }
  room.count++;
  return () => {
    if (--room.count > 0) return;
    rooms.delete(id);
    socket.off("connect", room.join);
    if (socket.connected) socket.emit("leave:rental", id);
  };
}
