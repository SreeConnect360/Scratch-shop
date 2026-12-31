allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

val newBuildDir: Directory =
    rootProject.layout.buildDirectory
        .dir("../../build")
        .get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    val newSubprojectBuildDir: Directory = newBuildDir.dir(project.name)
    project.layout.buildDirectory.value(newSubprojectBuildDir)
}
subprojects {
    project.evaluationDependsOn(":app")
}

// Plugins may ask for older tools; one set for all keeps the build small and predictable.
subprojects {
    val useSameTools = Action<Project> {
        extensions.findByType(com.android.build.gradle.LibraryExtension::class.java)?.apply {
            compileSdk = 36
            ndkVersion = "28.2.13676358"
        }
    }
    if (state.executed) useSameTools.execute(this) else afterEvaluate(useSameTools)
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
