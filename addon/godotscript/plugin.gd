@tool
extends EditorPlugin

const ServerScript := preload("res://addons/godotscript/server.gd")

var _server: Node


func _enter_tree() -> void:
	_server = ServerScript.new()
	_server.name = "GodotScriptServer"
	add_child(_server)


func _exit_tree() -> void:
	if is_instance_valid(_server):
		_server.stop()
		_server.queue_free()
	_server = null
