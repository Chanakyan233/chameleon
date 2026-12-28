export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { installWs } = await import("./server/ws");
    installWs();
  }
}
