package com.example.demo.employee.service;

import com.example.demo.base.entity.*;
import com.example.demo.base.repository.JobPositionRepository;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.dto.EmployeeRequest;
import com.example.demo.employee.dto.EmployeeResponse;
import com.example.demo.common.exception.BadRequestException;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmployeePositionsTest {
    private final JobPositionRepository repository = mock(JobPositionRepository.class);
    private final Employee employee = new Employee();
    private JobPosition position(long id, String name, long companyId) {
        var company = new Company(); company.setId(companyId);
        var position = new JobPosition(); position.setId(id); position.setName(name); position.setCompany(company);
        when(repository.findById(id)).thenReturn(Optional.of(position)); return position;
    }
    private void setup() { var company = new Company(); company.setId(7L); employee.setCompany(company); employee.setId(2L); }
    private EmployeeRequest request(Long primary, List<Long> additional) {
        var request = new EmployeeRequest(); request.setJobPositionId(primary); request.setAdditionalPositionIds(additional); return request;
    }
    @Test void oneEmployeeCanHoldFourPositionsWithoutNewAccountsOrManagers() {
        setup(); var ceo=position(1,"CEO",7); position(2,"Director",7); position(3,"HR Manager",7); position(4,"Sr. Partner",7);
        EmployeePositions.apply(employee,request(1L,List.of(2L,3L,4L)),repository);
        assertSame(ceo,employee.getJobPosition()); assertEquals(3,employee.getAdditionalPositions().size());
        assertNull(employee.getReportingManager()); assertNull(employee.getUser()); assertEquals(2L,employee.getId());
        var response=EmployeeResponse.from(employee); assertEquals(4,response.getPositions().size()); assertEquals(3,response.getAdditionalPositionIds().size());
    }
    @Test void legacyEditsPreservePositionsAndPrimaryIsNotDuplicated() {
        setup(); employee.setJobPosition(position(1,"CEO",7)); var director=position(2,"Director",7);employee.getAdditionalPositions().add(director);
        EmployeePositions.apply(employee,request(null,null),repository); assertEquals(Set.of(director),employee.getAdditionalPositions());
        EmployeePositions.apply(employee,request(2L,null),repository); assertSame(director,employee.getJobPosition());assertTrue(employee.getAdditionalPositions().isEmpty());
    }
    @Test void duplicatesAndPrimaryAreRemovedFromAdditionalList() {
        setup();position(1,"CEO",7);position(2,"Director",7);
        EmployeePositions.apply(employee,request(1L,List.of(1L,2L,2L)),repository);
        assertEquals(1,employee.getAdditionalPositions().size());assertEquals(2,EmployeePositions.summaries(employee).size());
    }
    @Test void explicitEmptyListRemovesAdditionalPositions() {
        setup();employee.setJobPosition(position(1,"CEO",7));employee.getAdditionalPositions().add(position(2,"Director",7));
        EmployeePositions.apply(employee,request(null,List.of()),repository);assertTrue(employee.getAdditionalPositions().isEmpty());assertNotNull(employee.getJobPosition());
    }
    @Test void crossCompanyAndInactivePositionsAreRejectedWithoutChangingEmployee() {
        setup();var primary=position(1,"CEO",7);employee.setJobPosition(primary);position(2,"Director",8);
        assertThrows(BadRequestException.class,()->EmployeePositions.apply(employee,request(1L,List.of(2L)),repository));
        var inactive=position(3,"HR Manager",7);inactive.setActive(false);
        assertThrows(BadRequestException.class,()->EmployeePositions.apply(employee,request(3L,List.of()),repository));assertSame(primary,employee.getJobPosition());
    }
    @Test void additionalPositionsNeedPrimaryAndInvalidIdsAreRejected() {
        setup();position(2,"Director",7);
        assertThrows(BadRequestException.class,()->EmployeePositions.apply(employee,request(null,List.of(2L)),repository));
        assertThrows(BadRequestException.class,()->EmployeePositions.apply(employee,request(null,Arrays.asList((Long)null)),repository));
        assertThrows(BadRequestException.class,()->EmployeePositions.apply(employee,request(null,List.of(-1L)),repository));
    }
    @Test void explicitlyClearingAllPositionsIsSupported() {
        setup();employee.setJobPosition(position(1,"CEO",7));employee.getAdditionalPositions().add(position(2,"Director",7));
        EmployeePositions.apply(employee,request(0L,List.of()),repository);assertNull(employee.getJobPosition());assertTrue(employee.getAdditionalPositions().isEmpty());
    }
}
