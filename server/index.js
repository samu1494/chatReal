import Express from "express";
import logger from "morgan"; //permite ver el tiempo y tipo de peticion y respuesta
import { createClient } from "@libsql/client";
import dotenv from "dotenv";
//importando socket.io; npm install socket.io
import { Server } from "socket.io";
import { createServer } from "node:http"; //
import { create } from "node:domain";

dotenv.config(); //cargar variables de entorno

const port = process.env.PORT || 3000;

const app = Express();
const server = createServer(app); //paso 1: crear un servidor http
const io = new Server(server, {
  connectionStateRecovery: {},
}); //paso 2: enviar ese servidor a socket.io
app.use(logger("dev"));

// crear conexion con la BD turso
const db = createClient({
  url: "libsql://glorious-monster-badoon-samu1494.aws-us-east-1.turso.io",
  authToken: process.env.DB_TOKEN,
});

await db.execute(
  `CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT, user TEXT)`
);

//si se dispara un evento de coneccion
io.on("connection", async (socket) => {
  console.log("a user has connected");

  socket.on("disconnect", () => {
    console.log("an user has disconnect");
  });
  // respuesta del servidor al mensaje recibido
  socket.on("chat message", async (msg) => {
    let result;
    const username = socket.handshake.auth.username ?? "anonymous";
    try {
      result = await db.execute({
        sql: "INSERT INTO messages (content, user) VALUES (:msg, :username)",
        args: { msg, username },
      });
    } catch (e) {
      console.error(e);
      return;
    }
    io.emit("chat message", msg, result.lastInsertRowid.toString(), username); //emite mensaje a todos los usuarios activos y envia el id del ultimo mensaje enviado
  });

  // si se ha conecto un nuevo cliente, recuperar mensajes
  if (!socket.recovered) {
    // recupera los mensajes anteriores sin conexion
    try {
      const results = await db.execute({
        sql: "SELECT id, content, user FROM messages WHERE id > ?",
        args: [socket.handshake.auth.serverOffset ?? 0],
      });

      results.rows.forEach((row) => {
        socket.emit("chat message", row.content, row.id.toString(), row.user);
      });
    } catch (e) {
      console.log(e);
    }
  }
});

app.get("/", (req, res) => {
  res.sendFile(process.cwd() + "/cliente/index.html");
});

//paso 3: en vez de escuchar la app, escuchas al servidor creado
server.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
