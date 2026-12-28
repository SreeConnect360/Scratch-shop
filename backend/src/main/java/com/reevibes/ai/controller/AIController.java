package com.reevibes.ai.controller;

import com.reevibes.ai.repository.AIActionLogRepository;
import com.reevibes.ai.repository.AICommandPatternRepository;
import com.reevibes.ai.repository.AIUnknownCommandRepository;
import com.reevibes.ai.service.AIFunctionRegistry;
import com.reevibes.ai.service.AIQueryProcessingService;
import com.reevibes.ai.security.SessionPrincipal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
@Slf4j
public class AIController {

    private static final int MAX_MESSAGE = 500;

    private final AIQueryProcessingService queryProcessingService;
    private final AIFunctionRegistry functionRegistry;
    private final AIActionLogRepository actionLogRepository;
    private final AICommandPatternRepository commandPatternRepository;
    private final AIUnknownCommandRepository unknownCommandRepository;

    @PostMapping("/chat")
    public ResponseEntity<?> handleChatRequest(
            @RequestAttribute(name = SessionPrincipal.REQUEST_ATTRIBUTE, required = false) SessionPrincipal principal,
            @RequestBody ChatRequest request) {
        try {
            String userId = principal != null ? principal.userId() : "GUEST";
            String message = request.getMessage() == null ? "" : request.getMessage().trim();
            if (message.isEmpty() || message.length() > MAX_MESSAGE) {
                return ResponseEntity.badRequest().body(Map.of("message", "Please ask in up to " + MAX_MESSAGE + " characters."));
            }
            // The conversation belongs to the signed-in customer. A session named by the browser could be someone else's.
            String sessionId = principal != null ? "session-" + userId : "guest-" + UUID.randomUUID();
            
            // Process query through Hybrid Intent Registry
            Map<String, Object> assistantResponse = queryProcessingService.processQuery(
                message,
                userId, 
                sessionId
            );

            // Execute the action in Backend Action Engine
            String intent = (String) assistantResponse.get("intent");
            @SuppressWarnings("unchecked")
            Map<String, Object> params = (Map<String, Object>) assistantResponse.get("parameters");
            Map<String, Object> actionResult = functionRegistry.executeAction(intent, params, userId);
            
            // Merge action execution status/message to client response payload
            assistantResponse.put("actionResult", actionResult);

            return ResponseEntity.ok(assistantResponse);
        } catch (Exception e) {
            log.error("Assistant request failed", e);
            return ResponseEntity.status(500).body("The assistant is unavailable right now.");
        }
    }

    @GetMapping("/analytics")
    public ResponseEntity<?> getAnalytics() {
        try {
            Map<String, Object> stats = new HashMap<>();
            
            long totalCommands = actionLogRepository.count();
            long successfulActions = actionLogRepository.countSuccessfulActions();
            long commandsLearned = commandPatternRepository.count();
            long unknownCount = unknownCommandRepository.count();
            
            // Calculate success rate
            double successRate = totalCommands > 0 ? ((double) successfulActions / totalCommands) * 100.0 : 100.0;
            
            // Retrieve Gemini call count (where fromGemini was true in logs)
            // For simple analytics, let's map unknown commands and action logs
            long geminiCalls = totalCommands - commandsLearned; 
            if (geminiCalls < 0) geminiCalls = 0;

            stats.put("totalCommands", totalCommands);
            stats.put("geminiCalls", geminiCalls);
            stats.put("commandsLearned", commandsLearned);
            stats.put("unknownCommands", unknownCount);
            stats.put("successRate", successRate);
            
            // Retrieve Top Intents Usage logs
            List<Map<String, Object>> topIntents = actionLogRepository.getTopIntentsUsage();
            stats.put("topIntents", topIntents);

            // Get unknown commands history list
            stats.put("unknownCommandsList", unknownCommandRepository.findAll());

            return ResponseEntity.ok(stats);
        } catch (Exception e) {
            log.error("Assistant figures could not be read", e);
            return ResponseEntity.status(500).body("The assistant's figures are unavailable right now.");
        }
    }

    public static class ChatRequest {
        private String message;
        private String userId;
        private String sessionId;

        public String getMessage() { return message; }
        public void setMessage(String message) { this.message = message; }

        public String getUserId() { return userId; }
        public void setUserId(String userId) { this.userId = userId; }

        public String getSessionId() { return sessionId; }
        public void setSessionId(String sessionId) { this.sessionId = sessionId; }
    }
}
