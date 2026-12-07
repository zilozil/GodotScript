@tool
extends Node

## Line-based JSON TCP server bound to 127.0.0.1 only.
## Protocol: one request per line: {"id": n, "tool": "name", "args": {...}}
## One response per line: {"id": n, "ok": bool, "result": ..., "error": "..."}

const PORT := 8265
const MAX_BUFFER_BYTES := 8 * 1024 * 1024

var _tcp: TCPServer
var _peers: Array[StreamPeerTCP] = []
var _buffers: Dictionary = {}
var _commands: Node


func _ready() -> void:
	_commands = preload("res://addons/godotscript/commands.gd").new()
	_commands.name = "Commands"
	add_child(_commands)
	_tcp = TCPServer.new()
	var err := _tcp.listen(PORT, "127.0.0.1")
	if err != OK:
		push_error("[GodotScript] cannot listen on 127.0.0.1:%d (error %d). Is another instance running?" % [PORT, err])
		_tcp = null
	else:
		print("[GodotScript] listening on 127.0.0.1:%d" % PORT)


func stop() -> void:
	if _tcp != null:
		_tcp.stop()
	for p in _peers:
		p.disconnect_from_host()
	_peers.clear()
	_buffers.clear()


func _process(_delta: float) -> void:
	if _tcp == null:
		return
	while _tcp.is_connection_available():
		var peer: StreamPeerTCP = _tcp.take_connection()
		peer.set_no_delay(true)
		_peers.append(peer)
		_buffers[peer] = ""
	var i := _peers.size() - 1
	while i >= 0:
		var p := _peers[i]
		var status := p.get_status()
		if status != StreamPeerTCP.STATUS_CONNECTED:
			_buffers.erase(p)
			_peers.remove_at(i)
		else:
			var avail := p.get_available_bytes()
			if avail > 0:
				var chunk: PackedByteArray = p.get_partial_data(avail)[1]
				var buf: String = _buffers.get(p, "") + chunk.get_string_from_utf8()
				if buf.length() > MAX_BUFFER_BYTES:
					buf = ""
				var nl := buf.find("\n")
				while nl != -1:
					var line := buf.substr(0, nl).strip_edges()
					buf = buf.substr(nl + 1)
					if line != "":
						p.put_data(_handle_line(line).to_utf8_buffer())
					nl = buf.find("\n")
				_buffers[p] = buf
		i -= 1


func _handle_line(line: String) -> String:
	var req = JSON.parse_string(line)
	if typeof(req) != TYPE_DICTIONARY or not req.has("tool"):
		return _reply(-1, false, null, "bad request: expected {id, tool, args}")
	var id: int = int(req.get("id", -1))
	var tool: String = String(req.get("tool", ""))
	var args = req.get("args", {})
	if typeof(args) != TYPE_DICTIONARY:
		return _reply(id, false, null, "args must be an object")
	var method := "cmd_" + tool
	if not _commands.has_method(method):
		return _reply(id, false, null, "unknown tool: %s" % tool)
	var res: Variant = _commands.call(method, args)
	if typeof(res) != TYPE_DICTIONARY or not res.has("ok"):
		return _reply(id, false, null, "internal error: malformed tool result")
	if bool(res.get("ok", false)):
		return _reply(id, true, res.get("result"), "")
	return _reply(id, false, null, String(res.get("error", "unknown error")))


func _reply(id: int, ok: bool, result: Variant, error: String) -> String:
	return JSON.stringify({"id": id, "ok": ok, "result": result, "error": error}) + "\n"
