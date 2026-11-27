import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Pattern;

/**
 * Writes UiUriTypes.java from ui-uri-types.json of the types library, one constant per entry, with
 * the description as Javadoc. Run by the build as: java GenerateUiUriTypes.java json folder package
 */
public final class GenerateUiUriTypes {

    private static final Pattern ENTRY = Pattern.compile(
        "\\{\\s*\"name\"\\s*:\\s*\"([A-Z][A-Z0-9_]*)\"\\s*,\\s*\"description\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"\\s*\\}");

    public static void main(final String[] arguments) throws Exception {
        final var json = Files.readString(Path.of(arguments[0]));
        final var target = Path.of(arguments[1], arguments[2].replace('.', '/'));
        final var constants = new StringBuilder();
        final var entries = ENTRY.matcher(json);
        while (entries.find()) {
            final var description = entries.group(2).replace("\\\"", "\"").replace("\\\\", "\\")
                .replace("*/", "*&#47;");
            constants.append("    /** ").append(description).append(" */\n")
                .append("    public static final String ").append(entries.group(1))
                .append(" = \"").append(entries.group(1)).append("\";\n\n");
        }
        if (constants.isEmpty()) {
            throw new IllegalStateException("no entry found in " + arguments[0]);
        }
        Files.createDirectories(target);
        Files.writeString(target.resolve("UiUriTypes.java"), """
            package %s;

            /** The values of ui-uri-type this cockpit user interface understands. */
            public final class UiUriTypes {

            %s    private UiUriTypes() {
                }

            }
            """.formatted(arguments[2], constants));
    }

}
