package com.example.demo.attendance.dto;

import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

@Getter
@Setter
public class AttendanceCalendarDayDto {

    private LocalDate date;
    private String dateName;
    private Long attendanceId;
    private LocalTime checkIn;
    private LocalDate checkInDate;
    private LocalTime checkOut;
    private LocalDate checkOutDate;
    private Instant checkInUtc;
    private Instant checkOutUtc;
    private String shiftName;
    private String workTypeName;
    private Double minimumHour;
    private Double workedHour;
    private Double pendingHour;
    private Double overtime;
    private List<String> types;
    private int penalties;
    private String status;
    private String rowClass;
    /** dayType: present | irregular | absent | on_leave | holiday | weekly_off | future */
    private String dayType;
    private String leaveTypeName;
    private boolean halfDayLeave;
    private String holidayName;
    private boolean checkoutNeedsReview;
    private boolean autoCheckedOut;
    private int lateCheckoutSeconds;
}
