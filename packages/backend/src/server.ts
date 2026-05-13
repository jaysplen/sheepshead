import { createServer } from "node:http";
const port = Number(process.env.PORT ?? 3001);

const server = createServer((req, res) => {
  if (req.url === "/healthz") {
    res.statusCode = 200;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  res.statusCode = 404;
  res.end("not found");
});

server.listen(port, () => {
  console.log(`backend stub listening on ${port}`);
});
