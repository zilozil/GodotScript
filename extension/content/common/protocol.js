(() => {
  const TOOLS = [
    ["ping", "{}", "check bridge and Godot connection; returns project name and engine version"],
    ["get_project_info", "{}", "project name, main scene, autoloads, currently open scene, playing state"],
    ["get_scene_tree", "{}", "full node tree of the currently open scene; node paths from it work in other tools"],
    ["list_files", '{"path": "res://"}', "list files and folders under a res:// path"],
    ["search_project", '{"query": "player"}', "text search across project files (.gd .tscn .tres .cfg .godot .md .gdshader); returns file, line, text"],
    ["read_file", '{"path": "res://scripts/player.gd"}', "read a file's text content"],
    ["write_file", '{"path": "res://scripts/player.gd", "content": "extends Node\\n"}', "create or overwrite a file (scripts, scenes, resources); filesystem rescans automatically"],
    ["delete_file", '{"path": "res://old.gd"}', "delete a file inside res://"],
    ["create_node", '{"class": "Area2D", "parent": ".", "name": "Hurtbox", "properties": {"monitoring": false}}', `instantiate a Node subclass into the open scene; property values may be plain JSON, or {"__type": "Vector2|Vector3|Color|Rect2|Quaternion", ...}, or {"__str": "<var_to_str text>"} for any Godot type`],
    ["delete_node", '{"path": "Hurtbox"}', "remove a node from the open scene"],
    ["get_property", '{"path": "Player", "property": "speed"}', `read a node property; non-JSON Godot types come back as {"__str": "..."} which you can pass back unchanged`],
    ["set_property", '{"path": "Player", "property": "speed", "value": 300}', "set a node property"],
    ["save_scene", "{}", "save the currently open scene"],
    ["play_current_scene", "{}", "run the open scene in the editor (visible game window)"],
    ["play_main_scene", "{}", "run the project's main scene"],
    ["stop_playing", "{}", "stop the running game"],
    ["is_playing", "{}", "check whether a game is currently running"],
    ["run_headless", '{"args": ["--quit-after", "300", "res://scenes/main.tscn"]}', "run the project headless and capture stdout+stderr and exit code; use it to verify scripts parse and run without errors; freezes the editor while it runs, so keep runs short"]
  ];

  function toolDoc() {
    return TOOLS.map(([name, args, desc]) => `- ${name} | args: ${args} | ${desc}`).join("\n");
  }

  function rules() {
    const fence = "```";
    return [
      "You are GodotScript, an AI agent that directly controls the user's Godot editor on their PC through a tool bridge.",
      "",
      "PROTOCOL (mandatory):",
      "1. To call a tool, reply with EXACTLY ONE fenced code block tagged godot containing a single JSON object, and nothing else after it:",
      `${fence}godot`,
      '{"tool": "TOOL_NAME", "args": { ... }}',
      fence,
      "2. Call exactly one tool per reply, then stop. The next user message will be prefixed [GodotScript] and contain the tool result. Never invent tool results.",
      '3. When the whole task is complete, reply with {"tool": "done", "args": {"summary": "what you built and how to use it"}} instead of a tool call.',
      "4. If a tool returns ok:false, read the error, fix the call, and retry. Prefer small steps: look at the scene tree and files before writing code.",
      "5. Write complete, runnable GDScript files (Godot 4.x syntax). After writing scripts or scenes, verify with run_headless before claiming success.",
      "6. Node paths: use the paths returned by get_scene_tree. '.' is the scene root.",
      "",
      "AVAILABLE TOOLS:",
      toolDoc()
    ].join("\n");
  }

  function buildFirstMessage(task) {
    return `${rules()}\n\n=== USER TASK ===\n${task}`;
  }

  function resultMessage(tool, result) {
    const text = JSON.stringify(result);
    const clipped = text.length > 12000 ? text.slice(0, 12000) + " ...[truncated]" : text;
    return `[GodotScript] tool result for "${tool}":\n${clipped}\n\nContinue with the next step. Reply with exactly one godot block, or {"tool": "done", "args": {"summary": "..."}} when finished.`;
  }

  function nudgeMessage(reason) {
    const fence = "```";
    return `[GodotScript] could not read a tool command from your reply (${reason}). Reply with EXACTLY ONE block:\n${fence}godot\n{"tool": "TOOL_NAME", "args": {}}\n${fence}\nor {"tool": "done", "args": {"summary": "..."}} if the task is finished. Plain prose is ignored.`;
  }

  function parseCommand(text) {
    const re = /```(?:godotscript|godot)\s*\n?([\s\S]*?)```/g;
    let m = null;
    let last = null;
    while ((m = re.exec(text)) !== null) {
      last = m[1];
    }
    if (!last) {
      return { ok: false, reason: "no ```godot block found" };
    }
    let cmd;
    try {
      cmd = JSON.parse(last.trim());
    } catch (e) {
      return { ok: false, reason: `invalid JSON in godot block: ${e.message}` };
    }
    if (!cmd || typeof cmd !== "object" || typeof cmd.tool !== "string" || !cmd.tool) {
      return { ok: false, reason: 'godot block must be {"tool": "...", "args": {}}' };
    }
    if (cmd.args !== undefined && (typeof cmd.args !== "object" || cmd.args === null || Array.isArray(cmd.args))) {
      return { ok: false, reason: "args must be an object" };
    }
    return { ok: true, command: { tool: cmd.tool, args: cmd.args || {} } };
  }

  window.GS_PROTOCOL = { TOOLS, buildFirstMessage, resultMessage, nudgeMessage, parseCommand };
})();
