@tool
extends Node

## Tool implementations called by server.gd. Every cmd_* returns {"ok": bool, "result": ...} or {"ok": false, "error": "..."}.


func _ok(result: Variant = null) -> Dictionary:
	return {"ok": true, "result": result}


func _err(msg: String) -> Dictionary:
	return {"ok": false, "error": msg}


# ---------- meta ----------


func cmd_ping(_args: Dictionary) -> Dictionary:
	return _ok({
		"pong": true,
		"project": ProjectSettings.get_setting("application/config/name", ""),
		"project_path": ProjectSettings.globalize_path("res://"),
		"engine": Engine.get_version_info().get("string", ""),
	})


func cmd_get_project_info(_args: Dictionary) -> Dictionary:
	var autoloads: Array = []
	for prop in ProjectSettings.get_property_list():
		var name := String(prop.get("name", ""))
		if name.begins_with("autoload/"):
			autoloads.append(name.trim_prefix("autoload/"))
	return _ok({
		"name": ProjectSettings.get_setting("application/config/name", ""),
		"main_scene": String(ProjectSettings.get_setting("application/run/main_scene", "")),
		"autoloads": autoloads,
		"scene": _edited_scene_path(),
		"playing": EditorInterface.is_playing_scene(),
	})


# ---------- scene ----------


func cmd_get_scene_tree(_args: Dictionary) -> Dictionary:
	var root := EditorInterface.get_edited_scene_root()
	if root == null:
		return _err("no scene open")
	return _ok(_serialize_node(root))


func _serialize_node(n: Node) -> Dictionary:
	var d := {
		"name": String(n.name),
		"class": n.get_class(),
		"path": String(n.get_path()),
		"children": [],
	}
	var groups := n.get_groups()
	if not groups.is_empty():
		d["groups"] = groups
	for c in n.get_children():
		d["children"].append(_serialize_node(c))
	return d


func cmd_create_node(args: Dictionary) -> Dictionary:
	var cls := String(args.get("class", ""))
	if cls == "" or not ClassDB.class_exists(cls):
		return _err("unknown class: %s" % cls)
	if not ClassDB.can_instantiate(cls):
		return _err("class cannot be instantiated: %s" % cls)
	var node: Node = ClassDB.instantiate(cls)
	var scene_root := EditorInterface.get_edited_scene_root()
	if scene_root == null:
		node.free()
		return _err("no scene open")
	var parent: Node = scene_root
	var parent_path := String(args.get("parent", ""))
	if parent_path != "":
		var found := scene_root.get_node_or_null(parent_path)
		if found == null:
			node.free()
			return _err("parent not found: %s" % parent_path)
		parent = found
	var node_name := String(args.get("name", ""))
	if node_name != "":
		node.name = node_name
	parent.add_child(node)
	node.owner = scene_root
	if args.has("properties") and typeof(args["properties"]) == TYPE_DICTIONARY:
		for key in args["properties"]:
			node.set(String(key), _to_variant(args["properties"][key]))
	return _ok({"path": String(node.get_path()), "class": node.get_class()})


func cmd_delete_node(args: Dictionary) -> Dictionary:
	var node := _find_node(String(args.get("path", "")))
	if node == null:
		return _err("node not found: %s" % String(args.get("path", "")))
	var path := String(node.get_path())
	node.get_parent().remove_child(node)
	node.free()
	return _ok({"deleted": path})


func cmd_set_property(args: Dictionary) -> Dictionary:
	var node := _find_node(String(args.get("path", "")))
	if node == null:
		return _err("node not found: %s" % String(args.get("path", "")))
	var prop := String(args.get("property", ""))
	if not prop in node.get_property_list().map(func(p): return String(p.get("name", ""))):
		return _err("unknown property on %s: %s" % [node.get_class(), prop])
	node.set(prop, _to_variant(args.get("value")))
	return _ok({"path": String(node.get_path()), "property": prop, "value": _from_variant(node.get(prop))})


func cmd_get_property(args: Dictionary) -> Dictionary:
	var node := _find_node(String(args.get("path", "")))
	if node == null:
		return _err("node not found: %s" % String(args.get("path", "")))
	var prop := String(args.get("property", ""))
	if not prop in node.get_property_list().map(func(p): return String(p.get("name", ""))):
		return _err("unknown property on %s: %s" % [node.get_class(), prop])
	return _ok(_from_variant(node.get(prop)))


func cmd_save_scene(_args: Dictionary) -> Dictionary:
	var root := EditorInterface.get_edited_scene_root()
	if root == null:
		return _err("no scene open")
	var err := EditorInterface.save_scene()
	if err != OK:
		return _err("save_scene failed with error %d" % err)
	return _ok({"saved": _edited_scene_path()})


func cmd_play_current_scene(_args: Dictionary) -> Dictionary:
	EditorInterface.play_current_scene()
	return _ok({"playing": true})


func cmd_play_main_scene(_args: Dictionary) -> Dictionary:
	EditorInterface.play_main_scene()
	return _ok({"playing": true})


func cmd_stop_playing(_args: Dictionary) -> Dictionary:
	EditorInterface.stop_playing_scene()
	return _ok({"playing": false})


func cmd_is_playing(_args: Dictionary) -> Dictionary:
	return _ok({"playing": EditorInterface.is_playing_scene()})


# ---------- filesystem ----------


func cmd_list_files(args: Dictionary) -> Dictionary:
	var dir_path := String(args.get("path", "res://"))
	var dir := DirAccess.open(dir_path)
	if dir == null:
		return _err("cannot open %s (error %d)" % [dir_path, DirAccess.get_open_error()])
	var files: Array = []
	var dirs: Array = []
	dir.list_dir_begin()
	var f := dir.get_next()
	while f != "":
		if not f.begins_with("."):
			if dir.current_is_dir():
				dirs.append(dir_path.path_join(f))
			else:
				files.append(dir_path.path_join(f))
		f = dir.get_next()
	dir.list_dir_end()
	files.sort()
	dirs.sort()
	return _ok({"path": dir_path, "dirs": dirs, "files": files})


func cmd_read_file(args: Dictionary) -> Dictionary:
	var path := String(args.get("path", ""))
	if not path.begins_with("res://"):
		return _err("path must be inside res://")
	var text := FileAccess.get_file_as_string(path)
	if text == "" and FileAccess.get_open_error() != OK:
		return _err("cannot read %s (error %d)" % [path, FileAccess.get_open_error()])
	return _ok({"path": path, "content": text})


func cmd_write_file(args: Dictionary) -> Dictionary:
	var path := String(args.get("path", ""))
	if not path.begins_with("res://"):
		return _err("path must be inside res://")
	if path.contains(".."):
		return _err("path must not contain '..'")
	var content := String(args.get("content", ""))
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		return _err("cannot write %s (error %d)" % [path, FileAccess.get_open_error()])
	f.store_string(content)
	f.close()
	_rescan()
	return _ok({"written": path, "bytes": content.length()})


func cmd_delete_file(args: Dictionary) -> Dictionary:
	var path := String(args.get("path", ""))
	if not path.begins_with("res://") or path.contains(".."):
		return _err("path must be inside res:// and not contain '..'")
	var err := DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	if err != OK:
		return _err("cannot delete %s (error %d)" % [path, err])
	_rescan()
	return _ok({"deleted": path})


func cmd_search_project(args: Dictionary) -> Dictionary:
	var query := String(args.get("query", ""))
	if query == "":
		return _err("query is required")
	var exts := ["gd", "tscn", "tres", "cfg", "godot", "md", "gdshader"]
	var matches: Array = []
	_search_dir("res://", query.to_lower(), exts, matches, 100)
	return _ok({"query": query, "matches": matches, "truncated": matches.size() >= 100})


func _search_dir(dir_path: String, query: String, exts: Array, matches: Array, limit: int) -> void:
	if matches.size() >= limit:
		return
	var dir := DirAccess.open(dir_path)
	if dir == null:
		return
	dir.list_dir_begin()
	var f := dir.get_next()
	while f != "" and matches.size() < limit:
		if not f.begins_with("."):
			var full := dir_path.path_join(f)
			if dir.current_is_dir():
				_search_dir(full, query, exts, matches, limit)
			elif exts.has(f.get_extension()):
				var text := FileAccess.get_file_as_string(full).to_lower()
				var from := 0
				while matches.size() < limit:
					var idx := text.find(query, from)
					if idx == -1:
						break
					var line_start := text.rfind("\n", idx) + 1
					var line_end := text.find("\n", idx)
					if line_end == -1:
						line_end = text.length()
					matches.append({
						"file": full,
						"line": text.substr(0, idx).count("\n") + 1,
						"text": text.substr(line_start, line_end - line_start).strip_edges().left(200),
					})
					from = line_end
		f = dir.get_next()
	dir.list_dir_end()


# ---------- execution ----------


func cmd_run_headless(args: Dictionary) -> Dictionary:
	var run_args: Array = args.get("args", ["--quit"])
	var exe := OS.get_executable_path()
	var argv: Array = ["--headless", "--path", ProjectSettings.globalize_path("res://")]
	argv.append_array(run_args)
	var output: Array = []
	var code := OS.execute(exe, argv, output, true, true)
	var text := ""
	for part in output:
		text += String(part)
	return _ok({
		"exit_code": code,
		"command": "godot --headless --path . " + " ".join(PackedStringArray(run_args)),
		"output": text.left(20000),
	})


# ---------- helpers ----------


func _find_node(path: String) -> Node:
	var root := EditorInterface.get_edited_scene_root()
	if root == null:
		return null
	if path == "" or path == ".":
		return root
	return root.get_node_or_null(path)


func _edited_scene_path() -> String:
	var root := EditorInterface.get_edited_scene_root()
	if root == null:
		return ""
	return String(root.scene_file_path)


func _rescan() -> void:
	EditorInterface.get_resource_filesystem().scan()


const JSON_TYPES := [TYPE_BOOL, TYPE_INT, TYPE_FLOAT, TYPE_STRING, TYPE_ARRAY, TYPE_DICTIONARY]


func _from_variant(v: Variant) -> Variant:
	if typeof(v) in JSON_TYPES:
		if typeof(v) == TYPE_ARRAY:
			var arr: Array = []
			for item in v:
				arr.append(_from_variant(item))
			return arr
		if typeof(v) == TYPE_DICTIONARY:
			var d: Dictionary = {}
			for k in v:
				d[String(k)] = _from_variant(v[k])
			return d
		return v
	return {"__str": var_to_str(v)}


func _to_variant(v: Variant) -> Variant:
	if typeof(v) == TYPE_DICTIONARY:
		if v.has("__str"):
			return str_to_var(String(v["__str"]))
		if v.has("__type"):
			match String(v["__type"]):
				"Vector2":
					return Vector2(float(v.get("x", 0.0)), float(v.get("y", 0.0)))
				"Vector3":
					return Vector3(float(v.get("x", 0.0)), float(v.get("y", 0.0)), float(v.get("z", 0.0)))
				"Color":
					return Color(float(v.get("r", 1.0)), float(v.get("g", 1.0)), float(v.get("b", 1.0)), float(v.get("a", 1.0)))
				"Rect2":
					return Rect2(float(v.get("x", 0.0)), float(v.get("y", 0.0)), float(v.get("w", 0.0)), float(v.get("h", 0.0)))
				"Quaternion":
					return Quaternion(float(v.get("x", 0.0)), float(v.get("y", 0.0)), float(v.get("z", 0.0)), float(v.get("w", 1.0)))
		var d: Dictionary = {}
		for k in v:
			d[k] = _to_variant(v[k])
		return d
	if typeof(v) == TYPE_ARRAY:
		var arr: Array = []
		for item in v:
			arr.append(_to_variant(item))
		return arr
	return v
