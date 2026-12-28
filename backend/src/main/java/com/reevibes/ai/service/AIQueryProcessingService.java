package com.reevibes.ai.service;

import com.reevibes.ai.model.*;
import com.reevibes.ai.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
@RequiredArgsConstructor
public class AIQueryProcessingService {

    private static final int MAX_LEARNED_PHRASE = 80;

    private final AIIntentRepository intentRepository;
    private final AICommandPatternRepository commandPatternRepository;
    private final AIUnknownCommandRepository unknownCommandRepository;
    private final AIActionLogRepository actionLogRepository;
    private final AIConversationRepository conversationRepository;
    private final CommandNormalizationService normalizationService;
    private final GeminiService geminiService;

    public Map<String, Object> processQuery(String message, String userId, String sessionId) {
        long startTime = System.currentTimeMillis();
        
        // Log conversation history
        AIConversation userMsg = new AIConversation();
        userMsg.setUserId(userId);
        userMsg.setSessionId(sessionId);
        userMsg.setMessage(message);
        userMsg.setSenderType("user");
        conversationRepository.save(userMsg);

        String normalized = normalizationService.normalize(message);
        
        String intentCode = null;
        Map<String, Object> parameters = new HashMap<>();
        String reply = null;
        boolean fromGemini = false;
        double confidence = 1.0;

        // Strict overrides to prevent incorrect redirects
        String lowerMsg = message.toLowerCase().trim();
        if (lowerMsg.contains("go to my cart") || lowerMsg.contains("go to cart") || lowerMsg.equals("cart") || lowerMsg.contains("show cart") || lowerMsg.contains("view cart")) {
            intentCode = "SHOW_CART";
            reply = "Here is your bag.";
        } else if (lowerMsg.contains("go to my wishlist") || lowerMsg.contains("go to wishlist") || lowerMsg.equals("wishlist") || lowerMsg.contains("show wishlist") || lowerMsg.contains("view wishlist")) {
            intentCode = "SHOW_WISHLIST";
            reply = "Here is your wishlist.";
        }

        // Priority 1: Exact Match in DB Patterns
        if (intentCode == null) {
            Optional<AICommandPattern> exactPattern = commandPatternRepository.findByCommandText(message);
            if (exactPattern.isPresent()) {
                intentCode = exactPattern.get().getIntent().getIntentCode();
                reply = getFallbackReply(intentCode, message);
            }
        }

        // Priority 2: Normalized Match in DB Patterns
        if (intentCode == null) {
            Optional<AICommandPattern> normPattern = commandPatternRepository.findByNormalizedCommand(normalized);
            if (normPattern.isPresent()) {
                intentCode = normPattern.get().getIntent().getIntentCode();
                reply = getFallbackReply(intentCode, message);
            }
        }

        // Priority 3: Similarity Search in DB Patterns (Levenshtein Similarity > 80%)
        if (intentCode == null) {
            List<AICommandPattern> allPatterns = commandPatternRepository.findAll();
            AICommandPattern bestPattern = null;
            double maxSimilarity = 0.0;
            
            for (AICommandPattern pattern : allPatterns) {
                double similarity = normalizationService.calculateSimilarity(message, pattern.getCommandText());
                if (similarity > maxSimilarity) {
                    maxSimilarity = similarity;
                    bestPattern = pattern;
                }
            }
            
            if (bestPattern != null && maxSimilarity >= 0.80) {
                intentCode = bestPattern.getIntent().getIntentCode();
                confidence = maxSimilarity;
                reply = getFallbackReply(intentCode, message);
            }
        }

        // Priority 4: Call Gemini AI
        if (intentCode == null) {
            fromGemini = true;
            List<AIConversation> history = conversationRepository.findBySessionIdOrderByCreatedAtAsc(sessionId);
            
            GeminiService.GeminiParsedResponse geminiResp = geminiService.queryGemini(message, userId, history);
            if (geminiResp != null) {
                intentCode = geminiResp.getIntent();
                confidence = geminiResp.getConfidence();
                parameters = geminiResp.getParameters();
                reply = geminiResp.getReply();

                // Learn command if confidence is high (>= 85%) and intent is valid
                if (confidence >= 0.85 && mayBeLearned(intentCode, message, userId)) {
                    Optional<AIIntent> matchedIntent = intentRepository.findByIntentCode(intentCode);
                    if (matchedIntent.isPresent()) {
                        AICommandPattern newPattern = new AICommandPattern();
                        newPattern.setIntent(matchedIntent.get());
                        newPattern.setCommandText(message);
                        newPattern.setNormalizedCommand(normalized);
                        commandPatternRepository.save(newPattern);
                    }
                } else {
                    // Log as unknown command for developer dashboard review
                    AIUnknownCommand unknown = new AIUnknownCommand();
                    unknown.setUserId(userId);
                    unknown.setCommandText(message);
                    unknown.setGeminiResponse(reply);
                    unknown.setConfidenceScore(confidence);
                    unknownCommandRepository.save(unknown);
                }
            }
        }

        // If all else fails, use a safe default
        if (intentCode == null) {
            String lower = message.toLowerCase();
            if (lower.contains("cart") || lower.contains("bag")) {
                intentCode = "SHOW_CART";
                reply = "Here is your bag.";
            } else if (lower.contains("wishlist") || lower.contains("saved")) {
                intentCode = "SHOW_WISHLIST";
                reply = "Here is your wishlist.";
            } else {
                intentCode = "SEARCH_PRODUCTS";
                parameters.put("searchQuery", message);
                reply = "Here is what we have for: " + message;
            }
        }

        // Action Executed Log
        long duration = System.currentTimeMillis() - startTime;
        AIActionLog log = new AIActionLog();
        log.setUserId(userId);
        log.setIntentCode(intentCode);
        log.setActionStatus("SUCCESS");
        log.setExecutionTime(duration);
        actionLogRepository.save(log);

        // Log assistant reply in conversation history
        AIConversation modelMsg = new AIConversation();
        modelMsg.setUserId(userId);
        modelMsg.setSessionId(sessionId);
        modelMsg.setMessage(reply);
        modelMsg.setSenderType("model");
        conversationRepository.save(modelMsg);

        // Response Payload structure for client
        Map<String, Object> clientResponse = new HashMap<>();
        clientResponse.put("intent", intentCode);
        clientResponse.put("parameters", parameters);
        clientResponse.put("reply", reply);
        clientResponse.put("fromGemini", fromGemini);
        clientResponse.put("confidence", confidence);

        return clientResponse;
    }

    /**
     * A learned phrase answers every shopper, so only signed-in people teach, and only phrases that open a page.
     * Otherwise one person could make a common word empty everyone's bag.
     */
    private static boolean mayBeLearned(String intentCode, String message, String userId) {
        return intentCode != null && intentCode.startsWith("SHOW_") && !"GUEST".equals(userId)
                && message.length() <= MAX_LEARNED_PHRASE;
    }

    private String getFallbackReply(String intentCode, String originalCommand) {
        switch (intentCode) {
            case "SHOW_CART": return "Here is your bag.";
            case "SHOW_WISHLIST": return "Here is your wishlist.";
            case "SHOW_ORDERS": return "Here are your orders.";
            case "SHOW_COUPONS": return "Here are the coupons you can use.";
            case "SHOW_SETTINGS": return "Opening your account.";
            case "SHOW_PROFILE": return "Opening your profile.";
            case "SHOW_WALLET": return "Opening your wallet.";
            case "SHOW_ADDRESSES": return "Opening your addresses.";
            case "CHANGE_THEME": return "Theme changed.";
            case "CHECKOUT_MENS_PRODUCTS": return "These are the men's items in your bag. Go to checkout?";
            case "CHECKOUT_WOMENS_PRODUCTS": return "These are the women's items in your bag. Go to checkout?";
            default: return "Here is what we have for: \"" + originalCommand + "\".";
        }
    }
}
