package com.reevibes.ai.repository;

import com.reevibes.ai.model.ReturnRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface ReturnRequestRepository extends JpaRepository<ReturnRequest, String> {
    List<ReturnRequest> findByCustomerId(String customerId);
    List<ReturnRequest> findByOrderId(String orderId);
    Optional<ReturnRequest> findFirstByShiprocketReturnOrderId(String shiprocketReturnOrderId);
    Optional<ReturnRequest> findFirstByReturnAwb(String returnAwb);
    Optional<ReturnRequest> findFirstByRazorpayRefundId(String razorpayRefundId);
}
