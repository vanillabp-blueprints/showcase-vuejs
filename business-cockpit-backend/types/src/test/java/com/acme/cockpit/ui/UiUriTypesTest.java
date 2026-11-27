package com.acme.cockpit.ui;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Modifier;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

/**
 * PKG-036: the types jar holds one constant per entry of ui-uri-types.json, EXTERNAL included, and
 * none points to a constant of VanillaBP.
 */
class UiUriTypesTest {

    private static final Pattern NAME_OF_AN_ENTRY = Pattern.compile("\"name\"\\s*:\\s*\"([A-Z_]+)\"");

    private static List<String> namesInTheTypesLibrary() throws Exception {
        final var file = Path.of(System.getProperty("bc-types.folder"), "ui-uri-types.json");
        return NAME_OF_AN_ENTRY.matcher(Files.readString(file)).results().map(match -> match.group(1)).toList();
    }

    @Test
    void thereIsOneConstantPerEntryOfTheTypesLibrary() throws Exception {
        final var constants = Arrays.stream(UiUriTypes.class.getDeclaredFields())
            .filter(field -> Modifier.isPublic(field.getModifiers()))
            .toList();

        assertThat(constants).extracting(java.lang.reflect.Field::getName)
            .containsExactlyInAnyOrderElementsOf(namesInTheTypesLibrary());
        assertThat(constants).allSatisfy(field -> {
            assertThat(Modifier.isStatic(field.getModifiers()) && Modifier.isFinal(field.getModifiers())).isTrue();
            assertThat(field.get(null)).isEqualTo(field.getName());
        });
    }

    @Test
    void externalIsAConstantOfTheClassItself() {
        assertThat(UiUriTypes.EXTERNAL).isEqualTo("EXTERNAL");
        assertThat(UiUriTypes.ES_MODULES).isEqualTo("ES_MODULES");
    }

    @Test
    void noConstantPointsToAConstantOfVanillaBp() throws Exception {
        final var classFile = UiUriTypes.class.getResourceAsStream("UiUriTypes.class").readAllBytes();

        assertThat(new String(classFile, java.nio.charset.StandardCharsets.ISO_8859_1)).doesNotContain("vanillabp");
    }

}
