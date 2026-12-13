import handler from "./exit_node.ts";

// Local Deno entry point. Keep EXIT_NODE_PSK in the runtime environment.
Deno.serve((request) => handler(request));
