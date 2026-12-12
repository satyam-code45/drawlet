// room passes are kept per room in localStorage and sent with every room request
export const roomPassKey = (roomId: string | number) => `roomToken:${roomId}`;

export function roomHeaders(roomId: string | number): Record<string, string> {
  return {
    authorization: localStorage.getItem("token") ?? "",
    "x-room-token": localStorage.getItem(roomPassKey(roomId)) ?? "",
  };
}
