export function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Trình duyệt chưa hỗ trợ định vị. Hãy dùng trình duyệt có GPS và kết nối bảo mật."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const { latitude: lat, longitude: lng } = coords;
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
          reject(new Error("Tọa độ không hợp lệ. Vui lòng thử định vị lại."));
          return;
        }
        resolve({ lat, lng });
      },
      (error) =>
        reject(
          new Error(
            error.code === 1
              ? "Chưa được cấp quyền vị trí. Hãy cho phép truy cập vị trí trong trình duyệt rồi thử lại."
              : error.code === 3
                ? "Định vị quá thời gian. Hãy thử lại ở nơi có tín hiệu tốt hơn."
                : "Không xác định được vị trí. Hãy kiểm tra GPS rồi thử lại."
          )
        ),
      { timeout: 8000, maximumAge: 0, enableHighAccuracy: true }
    );
  });
}
