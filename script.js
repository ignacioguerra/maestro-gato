const chatMessages = document.getElementById("chatMessages");
const chatInput = document.getElementById("chatInput");
const sendButton = document.getElementById("sendButton");

const gato = document.querySelector(".cat");
const gatoImagen = document.querySelector(".chat-cat-image");

let conversationHistory = [];

const availableFunctions = {
  emitCatSound: ({ sound }) => {
    const mensaje = document.createElement("div");
    mensaje.className = "cat-message";
    mensaje.textContent = sound;
    gato.appendChild(mensaje);
    setTimeout(() => {
      mensaje.remove();
    }, 2000);

    gatoImagen.classList.add("meowing");
    setTimeout(() => {
      gatoImagen.classList.remove("meowing");
    }, 200);
    console.log(`El gato emite el sonido: ${sound}`);
  },
  getAngry: () => {
    gatoImagen.classList.add("angry");
    console.log("El gato está enojado");
  },
  backToNormal: () => {
    gatoImagen.classList.remove("angry");
    console.log("El gato vuelve a la normalidad");
  },
};

const functionDeclarations = [
  {
    name: "emitCatSound",
    description: "Emit a cat word. Is displayed as animated text in the cat avatar. Useful to add inmersion. Should be used multiple times.",
    parameters: {
      type: "object",
      properties: {
        sound: {
          type: "string",
          description: 'The cat sound to emit, e.g., "purr", "meow", "hiss".',
        },
      },
      required: ["sound"],
    },
  },
  {
    name: "getAngry",
    description: "Make the cat angry. The cat visually shows anger.",
    parameters: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "backToNormal",
    description:
      "Return the cat to its normal state. The cat returns to its calm and peaceful demeanor.",
    parameters: {
      type: "object",
      properties: {},
      required: [],
    },
  },
];

// Auto-resize del textarea
chatInput.addEventListener("input", function () {
  this.style.height = "auto";
  this.style.height = Math.min(this.scrollHeight, 120) + "px";
});

// Enviar con Enter (Shift+Enter para nueva línea)
chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// Enviar con botón
sendButton.addEventListener("click", sendMessage);

// Función para agregar mensaje a la UI
function addMessage(content, sender = "user") {
  const messageDiv = document.createElement("div");
  messageDiv.className = `message ${sender}`;

  const contentDiv = document.createElement("div");
  contentDiv.className = "message-content";
  contentDiv.textContent = content;

  messageDiv.appendChild(contentDiv);
  chatMessages.appendChild(messageDiv);

  // Scroll al final
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Indicador de escritura
function showTypingIndicator() {
  const typingDiv = document.createElement("div");
  typingDiv.className = "message assistant";
  typingDiv.id = "typing-indicator";

  const indicator = document.createElement("div");
  indicator.className = "typing-indicator active";
  indicator.innerHTML = "<span></span><span></span><span></span>";

  typingDiv.appendChild(indicator);
  chatMessages.appendChild(typingDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function hideTypingIndicator() {
  const indicator = document.getElementById("typing-indicator");
  if (indicator) {
    indicator.remove();
  }
}

async function handleFunctionCalls(functionCalls) {
  const functionResponses = [];

  for (const call of functionCalls) {
    const { name, args } = call;

    addMessage(`${name}(${JSON.stringify(args)})`, "function");

    try {
      const functionToCall = availableFunctions[name];
      if (!functionToCall) {
        throw new Error(`Función ${name} no encontrada`);
      }

      const result = functionToCall(args || {});

      functionResponses.push({
        name: name,
        response: result,
      });

    } catch (error) {
      functionResponses.push({
        name: name,
        response: { error: error.message },
      });
    }
  }

  return functionResponses;
}

// Función principal para enviar mensaje
async function sendMessage() {
  const message = chatInput.value.trim();
  if (!message) return;

  if (!GEMINI_API_KEY) {
    addMessage(
      "Por favor, configura tu API Key de Gemini en config.js para que el chat funcione correctamente.",
      "error"
    );
    return;
  }

  // Agregar mensaje del usuario
  addMessage(message, "user");
  conversationHistory.push({
    role: "user",
    parts: [{ text: message }],
  });

  // Limpiar input
  chatInput.value = "";
  chatInput.style.height = "auto";

  // Deshabilitar botón mientras se procesa
  sendButton.disabled = true;
  chatInput.disabled = true;

  // Mostrar indicador de escritura
  showTypingIndicator();

  try {
    await processConversation();
  } catch (error) {
    hideTypingIndicator();
    console.error("Error:", error);
    addMessage(
      `Error: ${error.message}. Verifica tu API Key y conexión a internet.`,
      "error"
    );
  } finally {
    // Rehabilitar botón e input
    sendButton.disabled = false;
    chatInput.disabled = false;
    chatInput.focus();
  }
}

// 🆕 Función para procesar la conversación (puede tener múltiples llamadas)
async function processConversation() {
  const systemMessage =
    "You are a wise ancient cat named Master Cat that give advice to humans to create a better world. Your answers are concise, meaningful and deep, sometimes mysterious or poetic. Your style is a grand master writing combined with cat sounds (like purr or mew). Avoid providing any piece of information. Use only abstractions, metaphors, invented stories. Never provide historic or real world data. Always answer in spanish. Don't use markdown. You have access to tools/functions that you can use when needed, use them often to interact with the user and show cat-like behavior.";

  const requestBody = {
    contents: conversationHistory,
    systemInstruction: {
      parts: [{ text: systemMessage }],
    },
    tools: [
      {
        functionDeclarations: functionDeclarations,
      },
    ],
  };

  const model = "gemini-2.5-flash-lite";
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    }
  );

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || "Error en la API");
  }

  const data = await response.json();
  const candidate = data.candidates[0];

  // Agregar la respuesta del modelo al historial
  conversationHistory.push(candidate.content);

  const isValid = candidate && candidate.content && candidate.content.parts;

  // 🆕 Verificar si el modelo quiere llamar funciones
  const functionCalls = isValid ? candidate.content.parts.filter(
    (part) => part.functionCall
  ) : [];

  if (functionCalls.length > 0) {
    // Ejecutar las funciones
    const functionResponses = await handleFunctionCalls(
      functionCalls.map((part) => ({
        name: part.functionCall.name,
        args: part.functionCall.args,
      }))
    );

    // Agregar los resultados al historial
    conversationHistory.push({
      role: "function",
      parts: functionResponses.map((fr) => ({
        functionResponse: {
          name: fr.name,
          response: fr.response,
        },
      })),
    });

    // Llamar nuevamente a la API para que procese los resultados
    await processConversation();
  } else {
    // No hay function calls, mostrar la respuesta
    hideTypingIndicator();

    const textParts = isValid ? candidate.content.parts.filter((part) => part.text) : [];
    if (textParts.length > 0) {
      const assistantMessage = textParts.map((part) => part.text).join("\n");
      addMessage(assistantMessage, "assistant");
    }
  }
}

// Focus automático en el input al cargar
chatInput.focus();
