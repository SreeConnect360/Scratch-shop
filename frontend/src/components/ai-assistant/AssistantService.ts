// Sends shopper questions to the backend, and answers simple ones here when it cannot.
import { apiFetch } from "../../lib/auth-session";

export interface AssistantResponse {
  intent: string;
  parameters: Record<string, any>;
  reply: string;
}

export async function answerShopperQuestion(
  message: string,
  stateContext: {
    user: any;
    cart: any[];
    wishlist: string[];
    addresses: string[];
    coupons: any[];
    products: any[];
    orders: any[];
    walletBalance: number;
    notifications: any[];
  }
): Promise<AssistantResponse> {
  const userId = stateContext.user ? stateContext.user.id : "USR-1000";

  try {
    const response = await apiFetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        userId,
        sessionId: "session-" + userId
      })
    });

    if (!response.ok) {
      console.warn(`Spring Boot AI API returned status ${response.status}. Using local query parser fallback.`);
      return localFallbackParser(message);
    }

    const data = await response.json();
    if (!data?.intent || !data?.reply) return localFallbackParser(message);
    return {
      intent: data.intent,
      parameters: data.parameters || {},
      reply: data.reply
    };
  } catch (err) {
    console.error("Error connecting to Spring Boot backend, using local fallback parser:", err);
    return localFallbackParser(message);
  }
}

function localFallbackParser(message: string): AssistantResponse {
  const query = message.toLowerCase().replace(/['’]s\b/g, "");

  // 0. Greetings & Conversational overrides
  const greetings = ["hi", "hello", "hey", "good morning", "good afternoon", "good evening", "greetings", "namaste"];
  if (greetings.some(g => query === g || query.startsWith(g + " "))) {
    return {
      intent: "GREETING",
      parameters: {},
      reply: "Hello! How can I help? You can ask me to view your cart, check your wishlist, toggle dark mode, or search for specific products."
    };
  }

  const gratitude = ["thank you", "thanks", "appreciate it", "awesome", "great"];
  if (gratitude.some(g => query.includes(g))) {
    return {
      intent: "GRATITUDE",
      parameters: {},
      reply: "You're welcome. Ask me anything else you need."
    };
  }

  const help = ["help", "what can you do", "features", "how to use"];
  if (help.some(h => query.includes(h))) {
    return {
      intent: "HELP",
      parameters: {},
      reply: "You can ask me to:\n- Show your cart or wishlist\n- Search for products (e.g. 'find red dress')\n- Filter products by gender (e.g. 'show men\'s clothes')\n- Change theme to dark or light mode\n- Check your wallet balance"
    };
  }

  const isConversational = ["who are you", "what is your name", "how are you", "what's up"].some(q => query.includes(q));
  if (isConversational) {
    return {
      intent: "CONVERSATION",
      parameters: {},
      reply: "I am the ReeVibes shopping assistant. I can help you find pieces and manage your bag, wishlist and account."
    };
  }

  // 1. Cart and Wishlist overrides
  if (query.includes("cart") || query.includes("bag")) {
    return {
      intent: "SHOW_CART",
      parameters: {},
      reply: "Here is your bag."
    };
  }
  if (query.includes("wishlist") || query.includes("saved")) {
    return {
      intent: "SHOW_WISHLIST",
      parameters: {},
      reply: "Opening your wishlist."
    };
  }

  // 2. Theme controls
  if (query.includes("dark mode") || query.includes("noir mode") || query.includes("theme to dark")) {
    return {
      intent: "SWITCH_DARK_MODE",
      parameters: {},
      reply: "Switched to the dark theme."
    };
  }
  if (query.includes("light mode") || query.includes("theme to light")) {
    return {
      intent: "SWITCH_LIGHT_MODE",
      parameters: {},
      reply: "Switched to the light theme."
    };
  }

  // 3. Checkout gender specific
  if (query.includes("checkout") || query.includes("order") || query.includes("buy")) {
    if (/\bmen/.test(query)) {
      return {
        intent: "CHECKOUT_MENS_PRODUCTS",
        parameters: {},
        reply: "These are the men's items in your bag. Go to checkout?"
      };
    }
    if (query.includes("women")) {
      return {
        intent: "CHECKOUT_WOMENS_PRODUCTS",
        parameters: {},
        reply: "These are the women's items in your bag. Go to checkout?"
      };
    }
  }

  // 4. Navigation shortcuts
  if (query.includes("new arrival") || query.includes("latest")) {
    return { intent: "SHOW_NEW_ARRIVALS", parameters: {}, reply: "Here are the latest arrivals." };
  }
  if (query.includes("trend") || query.includes("popular")) {
    return { intent: "SHOW_TRENDING_PRODUCTS", parameters: {}, reply: "Here is what is trending." };
  }
  if (query.includes("collection") || query.includes("lookbook")) {
    return { intent: "SHOW_COLLECTIONS", parameters: {}, reply: "Here are our collections." };
  }
  if (query.includes("settings")) {
    return { intent: "SHOW_SETTINGS", parameters: {}, reply: "Opening your account." };
  }
  if (query.includes("coupon") || query.includes("promo")) {
    return { intent: "SHOW_COUPONS", parameters: {}, reply: "Opening your available coupons." };
  }
  if (query.includes("order") || query.includes("track")) {
    return { intent: "SHOW_ORDERS", parameters: {}, reply: "Opening your orders." };
  }
  if (query.includes("wallet") || query.includes("balance")) {
    return { intent: "SHOW_WALLET_BALANCE", parameters: {}, reply: "Opening your wallet." };
  }
  if (query.includes("address") || query.includes("delivery")) {
    return { intent: "SHOW_ADDRESSES", parameters: {}, reply: "Opening your addresses." };
  }
  if (query.includes("profile") || query.includes("account")) {
    return { intent: "SHOW_PROFILE", parameters: {}, reply: "Opening your profile." };
  }

  // 5. Default fallback: search products if it looks like a search query, else conversational fallback
  const productKeywords = ["show", "find", "search", "buy", "product", "dress", "shirt", "cape", "corset", "gown", "trench", "heel", "trouser", "top", "pant", "skirt", "jacket", "coat", "suit", "shoes", "wear", "outfit", "style", "mens", "womens", "collection", "look"];
  const containsProductKeyword = productKeywords.some(kw => query.includes(kw));

  if (containsProductKeyword || query.length < 20) {
    return {
      intent: "SEARCH_PRODUCTS",
      parameters: { searchQuery: message },
      reply: `Here is what we have for "${message}".`
    };
  }

  return {
    intent: "CHAT_FALLBACK",
    parameters: {},
    reply: "I did not understand that. Try asking for a product, your bag, your wishlist or your orders."
  };
}
