namespace ConnectivityConstants;

public struct SensorDescription
{
	public EHardwareProtocolType HardwareProtocolType;

	public string SensorName { get; set; }

	public string Address { get; set; }

	public string ManufactureName { get; set; }

	public string ModelNumber { get; set; }

	public string SerialNumber { get; set; }

	public bool IsConnected { get; set; }

	public bool HasPower { get; set; }

	public bool HasCadence { get; set; }

	public bool HasControllable { get; set; }

	public bool HasHeart { get; set; }

	public bool HasSpeed { get; set; }

	public long Power { get; set; }

	public string PowerWithUnit { get; set; }

	public long Cadence { get; set; }

	public string CadenceWithUnit { get; set; }

	public long Heart { get; set; }

	public string HeartWithUnit { get; set; }

	public long Speed { get; set; }

	public string SpeedWithUnit { get; set; }

	public DeviceInformationStruct GetDeviceInformation(EDeviceTypeEnum _deviceType)
	{
		DeviceInformationStruct deviceInformationStruct = default(DeviceInformationStruct);
		deviceInformationStruct.hardwareProtocolType = HardwareProtocolType;
		deviceInformationStruct.deviceType = _deviceType;
		deviceInformationStruct.deviceName = SensorName;
		deviceInformationStruct.deviceUuid = Address;
		deviceInformationStruct.manufactureName = ManufactureName;
		deviceInformationStruct.serialNumber = SerialNumber;
		deviceInformationStruct.modelNumber = ModelNumber;
		deviceInformationStruct.isConnected = IsConnected;
		deviceInformationStruct.hasPower = HasPower;
		deviceInformationStruct.hasCadence = HasCadence;
		deviceInformationStruct.hasHeart = HasHeart;
		deviceInformationStruct.hasSpeed = HasSpeed;
		deviceInformationStruct.hasControllable = HasControllable;
		DeviceInformationStruct result = deviceInformationStruct;
		switch (_deviceType)
		{
		case EDeviceTypeEnum.E_PowerSource:
		case EDeviceTypeEnum.E_Rowing:
			result.displayValue = PowerWithUnit;
			break;
		case EDeviceTypeEnum.E_SecondaryPower:
			result.displayValue = PowerWithUnit;
			break;
		case EDeviceTypeEnum.E_Cadence:
			result.displayValue = CadenceWithUnit;
			break;
		case EDeviceTypeEnum.E_HeartRate:
			result.displayValue = HeartWithUnit;
			break;
		case EDeviceTypeEnum.E_RunSpeedSensor:
			result.displayValue = CadenceWithUnit;
			break;
		case EDeviceTypeEnum.E_CycleSpeedSensor:
		case EDeviceTypeEnum.E_Treadmill:
			result.displayValue = SpeedWithUnit;
			break;
		default:
			result.displayValue = "";
			break;
		}
		return result;
	}
}
