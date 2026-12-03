package com.woncoin.common.architecture;

import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAPackage;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.simpleNameEndingWith;
import static com.tngtech.archunit.lang.conditions.ArchConditions.be;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.methods;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noFields;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noMethods;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.core.importer.Location;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.CompositeArchRule;
import java.util.List;

// 위반이 없는 모듈에서도 규칙 대상이 비어 있을 수 있어(common에는 entity가 없다) 모든 규칙에 allowEmptyShould를 켠다.
public final class ArchitectureRules {

  private static final String[] MONEY_TYPE_PACKAGES = {"..entity..", "..dto.."};
  private static final String MONEY_NAME = "(?i).*(amount|balance|price|fee).*";
  private static final String SPRING_TRANSACTIONAL =
      "org.springframework.transaction.annotation.Transactional";
  private static final String JAKARTA_TRANSACTIONAL = "jakarta.transaction.Transactional";
  private static final String ENTITY = "jakarta.persistence.Entity";
  private static final String REST_CONTROLLER =
      "org.springframework.web.bind.annotation.RestController";
  private static final String CONTROLLER = "org.springframework.stereotype.Controller";
  private static final String REPOSITORY = "org.springframework.stereotype.Repository";
  private static final String SPRING_DATA_REPOSITORY =
      "org.springframework.data.repository.Repository";

  // 멱등 처리는 호출한 서비스의 트랜잭션에 참여해야 해서 global에 있어도 이름이 IdempotencyService인 클래스만 예외로 둔다.
  private static final DescribedPredicate<JavaClass> TRANSACTIONAL_OWNER =
      resideInAPackage("..service..")
          .or(resideInAPackage("..idempotency..").and(simpleNameEndingWith("IdempotencyService")))
          .as("reside in ..service.. or be an ..idempotency..*IdempotencyService");

  public static final ArchRule NO_FLOATING_POINT_IN_ENTITY_OR_DTO =
      noFields()
          .that()
          .areDeclaredInClassesThat()
          .resideInAnyPackage(MONEY_TYPE_PACKAGES)
          .should()
          .haveRawType(double.class)
          .orShould()
          .haveRawType(Double.class)
          .orShould()
          .haveRawType(float.class)
          .orShould()
          .haveRawType(Float.class)
          .orShould()
          .haveRawType(double[].class)
          .orShould()
          .haveRawType(Double[].class)
          .orShould()
          .haveRawType(float[].class)
          .orShould()
          .haveRawType(Float[].class)
          .allowEmptyShould(true);

  public static final ArchRule NO_LONG_MONEY_IN_ENTITY_OR_DTO =
      noFields()
          .that()
          .areDeclaredInClassesThat()
          .resideInAnyPackage(MONEY_TYPE_PACKAGES)
          .and()
          .haveNameMatching(MONEY_NAME)
          .should()
          .haveRawType(long.class)
          .orShould()
          .haveRawType(Long.class)
          .orShould()
          .haveRawType(long[].class)
          .orShould()
          .haveRawType(Long[].class)
          .allowEmptyShould(true);

  public static final ArchRule CONTROLLER_DOES_NOT_USE_REPOSITORY =
      noClasses()
          .that()
          .resideInAPackage("..controller..")
          .should()
          .dependOnClassesThat()
          .resideInAPackage("..repository..")
          .allowEmptyShould(true);

  public static final ArchRule TRANSACTIONAL_ONLY_IN_SERVICE =
      CompositeArchRule.of(
              classes()
                  .that()
                  .areAnnotatedWith(SPRING_TRANSACTIONAL)
                  .or()
                  .areAnnotatedWith(JAKARTA_TRANSACTIONAL)
                  .should(be(TRANSACTIONAL_OWNER))
                  .allowEmptyShould(true))
          .and(
              methods()
                  .that()
                  .areAnnotatedWith(SPRING_TRANSACTIONAL)
                  .or()
                  .areAnnotatedWith(JAKARTA_TRANSACTIONAL)
                  .should()
                  .beDeclaredInClassesThat(TRANSACTIONAL_OWNER)
                  .allowEmptyShould(true));

  public static final ArchRule WEB3J_ONLY_IN_BLOCKCHAIN =
      noClasses()
          .that()
          .resideOutsideOfPackage("com.woncoin.broker.blockchain..")
          .should()
          .dependOnClassesThat()
          .resideInAPackage("org.web3j..")
          .allowEmptyShould(true);

  // Lombok @ToString·@EqualsAndHashCode는 바이트코드에 남지 않아 어노테이션 대신 만들어진 메서드를 본다.
  public static final ArchRule ENTITY_DOES_NOT_DECLARE_OBJECT_METHODS =
      noMethods()
          .that()
          .areDeclaredInClassesThat()
          .areAnnotatedWith(ENTITY)
          .should(be(objectMethod()))
          .allowEmptyShould(true);

  public static final ArchRule CONTROLLER_IN_CONTROLLER_PACKAGE =
      classes()
          .that()
          .areAnnotatedWith(REST_CONTROLLER)
          .or()
          .areAnnotatedWith(CONTROLLER)
          .should()
          .resideInAPackage("..controller..")
          .allowEmptyShould(true);

  public static final ArchRule REPOSITORY_IN_REPOSITORY_PACKAGE =
      classes()
          .that()
          .areAnnotatedWith(REPOSITORY)
          .or()
          .areAssignableTo(SPRING_DATA_REPOSITORY)
          .should()
          .resideInAPackage("..repository..")
          .allowEmptyShould(true);

  public static final ArchRule ENTITY_IN_ENTITY_PACKAGE =
      classes()
          .that()
          .areAnnotatedWith(ENTITY)
          .should()
          .resideInAPackage("..entity..")
          .allowEmptyShould(true);

  public static final ArchRule ALL =
      CompositeArchRule.of(NO_FLOATING_POINT_IN_ENTITY_OR_DTO)
          .and(NO_LONG_MONEY_IN_ENTITY_OR_DTO)
          .and(CONTROLLER_DOES_NOT_USE_REPOSITORY)
          .and(TRANSACTIONAL_ONLY_IN_SERVICE)
          .and(WEB3J_ONLY_IN_BLOCKCHAIN)
          .and(ENTITY_DOES_NOT_DECLARE_OBJECT_METHODS)
          .and(CONTROLLER_IN_CONTROLLER_PACKAGE)
          .and(REPOSITORY_IN_REPOSITORY_PACKAGE)
          .and(ENTITY_IN_ENTITY_PACKAGE);

  private ArchitectureRules() {}

  public static JavaClasses importMainClasses(String basePackage) {
    return new ClassFileImporter()
        .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
        .withImportOption(ArchitectureRules::isNotTestFixture)
        .importPackages(basePackage);
  }

  // 같은 모듈의 테스트에서는 testFixtures가 빌드 폴더가 아니라 Gradle이 만든 *-test-fixtures.jar로 올라온다.
  private static boolean isNotTestFixture(Location location) {
    return !location.contains("/testFixtures/") && !location.contains("-test-fixtures.jar");
  }

  private static DescribedPredicate<JavaMethod> objectMethod() {
    return DescribedPredicate.describe(
        "toString(), equals(Object) or hashCode()",
        method -> {
          List<JavaClass> parameters = method.getRawParameterTypes();
          return switch (method.getName()) {
            case "toString", "hashCode" -> parameters.isEmpty();
            case "equals" ->
                parameters.size() == 1 && parameters.get(0).isEquivalentTo(Object.class);
            default -> false;
          };
        });
  }
}
