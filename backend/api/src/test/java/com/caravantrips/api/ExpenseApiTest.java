package com.caravantrips.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.caravantrips.persistence.expense.ExpenseRepository;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.mongodb.MongoDBContainer;

/**
 * Runs the real app against a real MongoDB in Docker (Testcontainers), and
 * talks to it over HTTP the way the web app does.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ExpenseApiTest {

    @Container
    @ServiceConnection
    static final MongoDBContainer MONGO = new MongoDBContainer("mongo:8.0");

    private static final String EXPENSES = "/api/trips/himalayan-2026/expenses";

    private static final String FLIGHT = """
            {
              "description": "Bengaluru to Chandigarh flight, 3 people",
              "category": "travel",
              "date": "2026-11-01",
              "status": "paid",
              "paidBy": "aiiyan",
              "amount": { "amountMinor": 3340000, "currency": "INR" },
              "split": { "mode": "equal", "participants": ["utkarsh", "ankit", "aiiyan"] }
            }
            """;

    @Autowired
    MockMvc mvc;

    @Autowired
    ExpenseRepository expenses;

    @BeforeEach
    void startEmpty() {
        expenses.deleteAll();
    }

    @Test
    void servesTheDemoTrip() throws Exception {
        mvc.perform(get("/api/trips/himalayan-2026"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.homeCurrency").value("INR"))
                .andExpect(jsonPath("$.members.length()").value(4));
    }

    @Test
    void addsAnExpenseAndWorksOutTheSharesToThePaisa() throws Exception {
        create(UUID.randomUUID().toString(), FLIGHT)
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotent-Replayed", "false"))
                .andExpect(jsonPath("$.amount.amountMinor").value(3340000))
                .andExpect(jsonPath("$.sharesMinor.aiiyan").value(1113334))
                .andExpect(jsonPath("$.sharesMinor.ankit").value(1113333))
                .andExpect(jsonPath("$.sharesMinor.utkarsh").value(1113333));
    }

    @Test
    void theSameKeyTwiceSavesOneExpense() throws Exception {
        String key = UUID.randomUUID().toString();

        String first = create(key, FLIGHT).andReturn().getResponse().getContentAsString();
        String second = create(key, FLIGHT)
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotent-Replayed", "true"))
                .andReturn().getResponse().getContentAsString();

        assertThat(second).isEqualTo(first);
        assertThat(expenses.count()).isEqualTo(1);
    }

    @Test
    void theSameKeyWithADifferentBodyIsRefused() throws Exception {
        String key = UUID.randomUUID().toString();
        create(key, FLIGHT).andExpect(status().isCreated());

        create(key, FLIGHT.replace("3340000", "3340001"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Idempotency key reused"));
    }

    @Test
    void convertsAForeignAmountWithTheRateGivenAtEntry() throws Exception {
        String dinner = """
                {
                  "description": "Dinner in Bangkok",
                  "category": "food",
                  "date": "2026-12-26",
                  "status": "paid",
                  "paidBy": "ankit",
                  "amount": { "amountMinor": 123450, "currency": "THB" },
                  "fxRate": "2.4512",
                  "split": { "mode": "weighted", "weights": { "ankit": 2, "pranay": 1 } }
                }
                """;

        create(UUID.randomUUID().toString(), dinner)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.original.currency").value("THB"))
                .andExpect(jsonPath("$.fxRate").value("2.4512"))
                .andExpect(jsonPath("$.amount.amountMinor").value(302601))
                .andExpect(jsonPath("$.amount.currency").value("INR"))
                .andExpect(jsonPath("$.sharesMinor.ankit").value(201734))
                .andExpect(jsonPath("$.sharesMinor.pranay").value(100867));
    }

    @Test
    void refusesAForeignAmountWithoutARate() throws Exception {
        create(UUID.randomUUID().toString(), FLIGHT.replace("\"INR\"", "\"THB\""))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("exchange rate")));
    }

    @Test
    void refusesExactSharesThatDoNotAddUp() throws Exception {
        String drinks = FLIGHT.replace(
                "{ \"mode\": \"equal\", \"participants\": [\"utkarsh\", \"ankit\", \"aiiyan\"] }",
                "{ \"mode\": \"exact\", \"amountsMinor\": { \"utkarsh\": 3000000, \"ankit\": 300000 } }");

        create(UUID.randomUUID().toString(), drinks)
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("40000 minor units short")));
    }

    @Test
    void refusesSomeoneWhoIsNotOnTheTrip() throws Exception {
        create(UUID.randomUUID().toString(), FLIGHT.replace("\"paidBy\": \"aiiyan\"", "\"paidBy\": \"mallory\""))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("mallory is not on this trip"));
    }

    @Test
    void needsAnIdempotencyKey() throws Exception {
        mvc.perform(post(EXPENSES).contentType(MediaType.APPLICATION_JSON).content(FLIGHT))
                .andExpect(status().isBadRequest());
    }

    @Test
    void checksTheShapeOfTheBody() throws Exception {
        create(UUID.randomUUID().toString(), FLIGHT.replace("\"paid\"", "\"maybe\""))
                .andExpect(status().isBadRequest());
    }

    @Test
    void answersNotFoundForATripThatDoesNotExist() throws Exception {
        mvc.perform(get("/api/trips/no-such-trip/expenses"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Trip not found"));
    }

    @Test
    void worksOutWhoOwesWhom() throws Exception {
        create(UUID.randomUUID().toString(), FLIGHT).andExpect(status().isCreated());
        create(UUID.randomUUID().toString(), FLIGHT.replace("\"paid\"", "\"planned\"")).andExpect(status().isCreated());

        mvc.perform(get("/api/trips/himalayan-2026/balances"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.netMinor.aiiyan").value(2226666))
                .andExpect(jsonPath("$.netMinor.pranay").value(0))
                .andExpect(jsonPath("$.transfers.length()").value(2))
                .andExpect(jsonPath("$.transfers[0].from").value("ankit"))
                .andExpect(jsonPath("$.transfers[0].to").value("aiiyan"))
                .andExpect(jsonPath("$.transfers[0].amountMinor").value(1113333));
    }

    @Test
    void listsATripsExpenses() throws Exception {
        create(UUID.randomUUID().toString(), FLIGHT).andExpect(status().isCreated());

        mvc.perform(get(EXPENSES))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].split.mode").value("equal"));
    }

    private ResultActions create(String key, String body) throws Exception {
        return mvc.perform(post(EXPENSES)
                .header("Idempotency-Key", key)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }
}
