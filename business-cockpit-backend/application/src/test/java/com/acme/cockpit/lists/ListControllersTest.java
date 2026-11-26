package com.acme.cockpit.lists;

import static org.assertj.core.api.Assertions.assertThat;

import io.vanillabp.cockpit.tasklist.api.v1.AbstractUserTaskListGuiApiController;
import io.vanillabp.cockpit.workflowlist.api.v1.AbstractWorkflowListGuiApiController;
import io.vanillabp.cockpit.workflowmodules.api.v1.AbstractWorkflowModulesGuiApiController;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Proves BE-004: one controller per list of the user interface, and the controller of the workflow modules. */
class ListControllersTest {

    private static String pathOf(final Class<?> controller) {
        assertThat(controller).hasAnnotation(RestController.class);
        return controller.getAnnotation(RequestMapping.class).path()[0];
    }

    @Test
    void theTaskListAnswersTheBasePathOfTheAllTasksScreen() {
        assertThat(TaskListController.class).isAssignableTo(AbstractUserTaskListGuiApiController.class);
        assertThat(pathOf(TaskListController.class)).isEqualTo("/gui/api/v1");
    }

    @Test
    void theOwnTasksAnswerTheCurrentUserPath() {
        assertThat(OwnTaskListController.class).isAssignableTo(AbstractUserTaskListGuiApiController.class);
        assertThat(pathOf(OwnTaskListController.class)).isEqualTo("/gui/api/v1/current-user");
    }

    @Test
    void theCaseListAnswersTheBasePath() {
        assertThat(CaseListController.class).isAssignableTo(AbstractWorkflowListGuiApiController.class);
        assertThat(pathOf(CaseListController.class)).isEqualTo("/gui/api/v1");
    }

    @Test
    void theWorkflowModulesAreAlwaysThere() {
        assertThat(WorkflowModulesController.class).isAssignableTo(AbstractWorkflowModulesGuiApiController.class);
        assertThat(pathOf(WorkflowModulesController.class)).isEqualTo("/gui/api/v1");
    }

}
